<?php

namespace App\Services;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Models\AdminUser;
use App\Models\Specimen;
use App\Models\SpecimenBorrowing;
use App\Models\SpecimenBorrowingAttachment;
use App\Models\SpecimenBorrowingLend;
use App\Models\SpecimenBorrowingReturn;
use App\Models\SpecimenInventoryAnomaly;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Throwable;

/**
 * Borrowing business logic for U-BRW-01..06 and A-BRW-01..08.
 */
class BorrowingService
{
    private const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;

    private const ATTACHMENT_ALLOWED_MIMES = [
        'application/pdf',
        'image/jpeg',
        'image/png',
    ];

    private const PURPOSE_TYPES = [
        'teaching',
        'research',
        'campus_display',
        'other',
    ];

    public function __construct(
        private readonly InventoryService $inventoryService,
        private readonly OperationLogService $operationLogService,
        private readonly NotificationService $notificationService,
        private readonly MediaStorageService $mediaStorageService,
    ) {}

    /**
     * U-BRW-01: Submit a specimen borrowing request.
     */
    public function submit(User $user, array $data): SpecimenBorrowing
    {
        $specimenId = (int) ($data['specimen_id'] ?? 0);
        $requestQuantity = (int) ($data['request_quantity'] ?? 0);
        $purposeType = (string) ($data['purpose_type'] ?? '');
        $plannedBorrowDate = Carbon::parse((string) ($data['planned_borrow_date'] ?? ''))->startOfDay();
        $expectedReturnDate = Carbon::parse((string) ($data['expected_return_date'] ?? ''))->startOfDay();

        if (! in_array($purposeType, self::PURPOSE_TYPES, true)) {
            throw $this->error(42201, '借用用途不合法', [
                'errors' => ['purpose_type' => ['in']],
            ]);
        }

        if ($requestQuantity <= 0) {
            throw $this->error(42201, '申请数量必须大于0', [
                'errors' => ['request_quantity' => ['min']],
            ]);
        }

        if ($plannedBorrowDate->lt(now()->startOfDay()) || $expectedReturnDate->lt($plannedBorrowDate)) {
            throw $this->error(42201, '借用或归还日期不合法', [
                'errors' => ['planned_borrow_date' => ['date']],
            ]);
        }

        return DB::transaction(function () use ($user, $data, $specimenId, $requestQuantity, $purposeType, $plannedBorrowDate, $expectedReturnDate): SpecimenBorrowing {
            $specimen = Specimen::query()
                ->whereKey($specimenId)
                ->lockForUpdate()
                ->first();

            if (! $specimen instanceof Specimen) {
                throw $this->error(40401, '标本不存在');
            }

            if ($specimen->display_status !== 'published' || ! (bool) $specimen->allow_borrow) {
                throw $this->error(40901, '标本不可借用或已下架');
            }

            if ((int) $specimen->available_quantity < $requestQuantity) {
                throw $this->error(40903, '申请数量超过当前可借库存');
            }

            return SpecimenBorrowing::query()->create([
                'borrowing_no' => $this->generateBorrowingNo(),
                'user_id' => (int) $user->id,
                'specimen_id' => (int) $specimen->id,
                'request_quantity' => $requestQuantity,
                'purpose_type' => $purposeType,
                'purpose_detail' => isset($data['purpose_detail']) ? (string) $data['purpose_detail'] : null,
                'planned_borrow_date' => $plannedBorrowDate->toDateString(),
                'expected_return_date' => $expectedReturnDate->toDateString(),
                'contact_name' => (string) ($data['contact_name'] ?? ''),
                'contact_phone' => (string) ($data['contact_phone'] ?? ''),
                'status' => 'pending_review',
            ]);
        });
    }

    /**
     * U-BRW-02: Upload a private supporting attachment for a pending request.
     */
    public function uploadAttachment(User $user, int $borrowingId, UploadedFile $file): SpecimenBorrowingAttachment
    {
        $borrowing = $this->findBorrowing($borrowingId);

        if ((int) $borrowing->user_id !== (int) $user->id) {
            throw $this->error(40302, '无权操作该借用申请');
        }

        if ($borrowing->status !== 'pending_review') {
            throw $this->error(40901, '当前申请状态不允许上传附件');
        }

        $mimeType = $file->getMimeType() ?: $file->getClientMimeType();
        if (! in_array($mimeType, self::ATTACHMENT_ALLOWED_MIMES, true) || (int) $file->getSize() > self::ATTACHMENT_MAX_BYTES) {
            throw $this->error(42203, '文件类型或大小不符合要求');
        }

        $stored = $this->mediaStorageService->uploadPrivateAttachment($file, 'borrowing-attachments');

        $filePath = null;
        $storedOriginalName = null;
        $storedMimeType = null;
        $storedSize = null;

        if (is_array($stored)) {
            $filePath = $stored['file_path'] ?? $stored['path'] ?? null;
            $storedOriginalName = $stored['original_name'] ?? null;
            $storedMimeType = $stored['mime_type'] ?? null;
            $storedSize = $stored['file_size_bytes'] ?? $stored['size'] ?? null;
        } elseif (is_object($stored)) {
            $filePath = $stored->file_path ?? $stored->path ?? null;
            $storedOriginalName = $stored->original_name ?? null;
            $storedMimeType = $stored->mime_type ?? null;
            $storedSize = $stored->file_size_bytes ?? $stored->size ?? null;
        } else {
            $filePath = (string) $stored;
        }

        if (! is_string($filePath) || trim($filePath) === '') {
            throw $this->error(50001, '附件存储失败');
        }

        return SpecimenBorrowingAttachment::query()->create([
            'borrowing_id' => (int) $borrowing->id,
            'file_path' => $filePath,
            'original_name' => (string) ($storedOriginalName ?? $file->getClientOriginalName()),
            'mime_type' => (string) ($storedMimeType ?? $mimeType),
            'file_size_bytes' => (int) ($storedSize ?? $file->getSize()),
            'uploaded_at' => now(),
        ]);
    }

    /**
     * U-BRW-03: Delete an attachment from a pending request.
     */
    public function deleteAttachment(User $user, int $borrowingId, int $attachmentId): void
    {
        $borrowing = $this->findBorrowing($borrowingId);

        if ((int) $borrowing->user_id !== (int) $user->id) {
            throw $this->error(40302, '无权操作该借用申请');
        }

        if ($borrowing->status !== 'pending_review') {
            throw $this->error(40901, '申请已进入审核，不允许修改附件');
        }

        $attachment = SpecimenBorrowingAttachment::query()
            ->whereKey($attachmentId)
            ->where('borrowing_id', (int) $borrowing->id)
            ->first();

        if (! $attachment instanceof SpecimenBorrowingAttachment) {
            throw $this->error(40401, '附件不存在');
        }

        $this->deleteStoredAttachmentFile((string) $attachment->file_path);
        $attachment->delete();
    }

    /**
     * U-BRW-06: User cancels their own pending request.
     */
    public function cancelByUser(User $user, int $borrowingId, ?string $reason = null): SpecimenBorrowing
    {
        return DB::transaction(function () use ($user, $borrowingId, $reason): SpecimenBorrowing {
            $borrowing = $this->lockBorrowing($borrowingId);

            if ((int) $borrowing->user_id !== (int) $user->id) {
                throw $this->error(40302, '无权操作该借用申请');
            }

            if ($borrowing->status === 'cancelled') {
                return $borrowing;
            }

            if (! in_array($borrowing->status, ['pending_review', 'pending_lend'], true)) {
                throw $this->error(40901, '仅待审核状态可撤回');
            }

            $trimmedReason = $reason !== null ? trim($reason) : '';

            $borrowing->status = 'cancelled';
            $borrowing->cancelled_by_type = 'user';
            $borrowing->cancelled_by_admin_id = null;
            $borrowing->cancelled_at = now();
            $borrowing->cancel_reason = $trimmedReason !== '' ? $trimmedReason : null;
            $borrowing->save();

            return $borrowing->refresh();
        });
    }

    /**
     * A-BRW-04: Review a borrowing request (approve or reject).
     */
    public function review(AdminUser $admin, int $borrowingId, string $decision, ?string $reviewNote = null): SpecimenBorrowing
    {
        $normalizedDecision = strtolower(trim($decision));
        $isApprove = in_array($normalizedDecision, ['approve', 'approved'], true);
        $isReject = in_array($normalizedDecision, ['reject', 'rejected'], true);

        if (! $isApprove && ! $isReject) {
            throw $this->error(42201, '审核结果不合法');
        }

        $trimmedNote = $reviewNote !== null ? trim($reviewNote) : '';

        if ($isReject && $trimmedNote === '') {
            throw $this->error(42201, '拒绝原因必填', [
                'errors' => ['review_note' => ['required']],
            ]);
        }

        $borrowing = DB::transaction(function () use ($admin, $borrowingId, $isApprove, $trimmedNote): SpecimenBorrowing {
            $borrowing = $this->lockBorrowing($borrowingId);

            if ($borrowing->status !== 'pending_review') {
                throw $this->error(40901, '仅待审核申请可审核');
            }

            $borrowing->status = $isApprove ? 'pending_lend' : 'rejected';
            $borrowing->reviewed_by = (int) $admin->id;
            $borrowing->reviewed_at = now();
            $borrowing->review_note = $trimmedNote !== '' ? $trimmedNote : null;
            $borrowing->save();

            $this->operationLogService->recordBusinessOperation(
                admin: $admin,
                module: 'borrowing',
                action: $isApprove ? 'approve' : 'reject',
                summary: sprintf(
                    '借用申请 %s %s',
                    $borrowing->borrowing_no,
                    $isApprove ? '审核通过' : '审核拒绝',
                ),
                targetType: 'specimen_borrowing',
                targetId: (int) $borrowing->id,
                detail: [
                    'borrowing_id' => (int) $borrowing->id,
                    'borrowing_no' => $borrowing->borrowing_no,
                    'decision' => $isApprove ? 'approved' : 'rejected',
                    'status' => $borrowing->status,
                    'review_note' => $borrowing->review_note,
                ],
            );

            return $borrowing->refresh();
        });

        $this->notifySafely($isApprove ? 'borrowing_approved' : 'borrowing_rejected', $borrowing);

        return $borrowing;
    }

    /**
     * A-BRW-05: Admin cancels a pending request.
     */
    public function cancelByAdmin(AdminUser $admin, int $borrowingId, string $reason): SpecimenBorrowing
    {
        $trimmedReason = trim($reason);

        if ($trimmedReason === '') {
            throw $this->error(42201, '取消原因必填', [
                'errors' => ['cancel_reason' => ['required']],
            ]);
        }

        return DB::transaction(function () use ($admin, $borrowingId, $trimmedReason): SpecimenBorrowing {
            $borrowing = $this->lockBorrowing($borrowingId);

            if (! in_array($borrowing->status, ['pending_review', 'pending_lend'], true)) {
                throw $this->error(40901, '当前状态不可取消，借出后请走归还流程');
            }

            $borrowing->status = 'cancelled';
            $borrowing->cancelled_by_type = 'admin';
            $borrowing->cancelled_by_admin_id = (int) $admin->id;
            $borrowing->cancelled_at = now();
            $borrowing->cancel_reason = $trimmedReason;
            $borrowing->save();

            $this->operationLogService->recordBusinessOperation(
                admin: $admin,
                module: 'borrowing',
                action: 'cancel',
                summary: sprintf('管理员取消借用申请 %s', $borrowing->borrowing_no),
                targetType: 'specimen_borrowing',
                targetId: (int) $borrowing->id,
                detail: [
                    'borrowing_id' => (int) $borrowing->id,
                    'borrowing_no' => $borrowing->borrowing_no,
                    'cancel_reason' => $trimmedReason,
                    'stock_changed' => false,
                ],
            );

            return $borrowing->refresh();
        });
    }

    /**
     * A-BRW-07: Register the actual lend-out and deduct inventory.
     */
    public function lend(AdminUser $admin, int $borrowingId, int $actualQuantity, ?string $note = null): SpecimenBorrowing
    {
        if ($actualQuantity <= 0) {
            throw $this->error(42205, '实际借出数量超过申请数量或可借库存');
        }

        return DB::transaction(function () use ($admin, $borrowingId, $actualQuantity, $note): SpecimenBorrowing {
            $borrowing = $this->lockBorrowing($borrowingId);

            if ($borrowing->status !== 'pending_lend') {
                throw $this->error(40901, '当前状态不允许登记借出');
            }

            $existingLend = SpecimenBorrowingLend::query()
                ->where('borrowing_id', (int) $borrowing->id)
                ->exists();

            if ($existingLend) {
                throw $this->error(40902, '该申请已登记借出');
            }

            if ($actualQuantity > (int) $borrowing->request_quantity) {
                throw $this->error(42205, '实际借出数量超过申请数量或可借库存');
            }

            $specimen = Specimen::query()
                ->whereKey((int) $borrowing->specimen_id)
                ->lockForUpdate()
                ->first();

            if (! $specimen instanceof Specimen) {
                throw $this->error(40401, '标本不存在');
            }

            if ((int) $specimen->available_quantity < $actualQuantity) {
                throw $this->error(40903, '可借库存不足');
            }

            $lend = SpecimenBorrowingLend::query()->create([
                'borrowing_id' => (int) $borrowing->id,
                'actual_quantity' => $actualQuantity,
                'lent_at' => now(),
                'handled_by' => (int) $admin->id,
                'remark' => $note !== null && trim($note) !== '' ? trim($note) : null,
            ]);

            $operationNo = $this->inventoryService->recordLendOut(
                $specimen,
                $borrowing,
                $lend,
                $admin,
                $actualQuantity,
                $note,
            );

            $borrowing->status = 'borrowed';
            $borrowing->save();

            $this->operationLogService->recordBusinessOperation(
                admin: $admin,
                module: 'borrowing',
                action: 'lend',
                summary: sprintf('借用申请 %s 实际借出 %d 件', $borrowing->borrowing_no, $actualQuantity),
                targetType: 'specimen_borrowing',
                targetId: (int) $borrowing->id,
                detail: [
                    'borrowing_id' => (int) $borrowing->id,
                    'borrowing_no' => $borrowing->borrowing_no,
                    'lend_id' => (int) $lend->id,
                    'specimen_id' => (int) $specimen->id,
                    'actual_quantity' => $actualQuantity,
                    'operation_no' => $operationNo,
                    'status' => 'borrowed',
                ],
            );

            return $borrowing->refresh();
        });
    }

    /**
     * A-BRW-08: Accept a partial or full return, including damaged/lost quantities.
     */
    public function acceptReturn(
        AdminUser $admin,
        int $borrowingId,
        int $normalQty,
        int $damagedQty,
        int $lostQty,
        ?string $anomalyNote = null,
        ?string $note = null,
    ): SpecimenBorrowing {
        if ($normalQty < 0 || $damagedQty < 0 || $lostQty < 0) {
            throw $this->error(42207, '归还数量不能为负数');
        }

        $totalReturn = $normalQty + $damagedQty + $lostQty;
        if ($totalReturn <= 0) {
            throw $this->error(42207, '归还数量合计必须大于0');
        }

        $trimmedAnomalyNote = $anomalyNote !== null ? trim($anomalyNote) : '';

        if (($damagedQty + $lostQty) > 0 && $trimmedAnomalyNote === '') {
            throw $this->error(42207, '损坏或丢失必须填写异常说明');
        }

        $borrowing = DB::transaction(function () use (
            $admin,
            $borrowingId,
            $normalQty,
            $damagedQty,
            $lostQty,
            $trimmedAnomalyNote,
            $note,
            $totalReturn,
        ): SpecimenBorrowing {
            $borrowing = $this->lockBorrowing($borrowingId);

            if (! in_array($borrowing->status, ['borrowed', 'lent', 'overdue', 'partially_returned'], true)) {
                throw $this->error(40901, '当前状态不允许归还验收');
            }

            $lend = SpecimenBorrowingLend::query()
                ->where('borrowing_id', (int) $borrowing->id)
                ->first();

            if (! $lend instanceof SpecimenBorrowingLend) {
                throw $this->error(40901, '借用申请尚未登记借出');
            }

            $actualQuantity = (int) $lend->actual_quantity;

            $previousReturns = SpecimenBorrowingReturn::query()
                ->where('borrowing_id', (int) $borrowing->id)
                ->get();

            $previouslyReturned = 0;
            foreach ($previousReturns as $previousReturn) {
                $previouslyReturned += (int) $previousReturn->good_quantity
                    + (int) $previousReturn->damaged_quantity
                    + (int) $previousReturn->lost_quantity;
            }

            $remainingBefore = $actualQuantity - $previouslyReturned;

            if ($totalReturn > $remainingBefore) {
                throw $this->error(40906, '归还数量超过剩余未还数量');
            }

            $specimen = Specimen::query()
                ->whereKey((int) $borrowing->specimen_id)
                ->lockForUpdate()
                ->first();

            if (! $specimen instanceof Specimen) {
                throw $this->error(40401, '标本不存在');
            }

            $returnRecord = SpecimenBorrowingReturn::query()->create([
                'borrowing_id' => (int) $borrowing->id,
                'good_quantity' => $normalQty,
                'damaged_quantity' => $damagedQty,
                'lost_quantity' => $lostQty,
                'returned_at' => now(),
                'accepted_by' => (int) $admin->id,
                'anomaly_note' => ($damagedQty + $lostQty) > 0 ? $trimmedAnomalyNote : null,
            ]);

            $damagedAnomaly = null;
            $lostAnomaly = null;
            $anomalyIds = [];
            $anomalyReasonSource = $trimmedAnomalyNote !== '' ? $trimmedAnomalyNote : $note;

            if ($damagedQty > 0) {
                $damagedAnomaly = SpecimenInventoryAnomaly::query()->create([
                    'anomaly_no' => $this->generateAnomalyNo(),
                    'specimen_id' => (int) $specimen->id,
                    'borrowing_id' => (int) $borrowing->id,
                    'borrowing_return_id' => (int) $returnRecord->id,
                    'source_type' => 'borrow_return',
                    'anomaly_type' => 'damaged',
                    'status' => 'pending_repair',
                    'quantity' => $damagedQty,
                    'reason' => $anomalyReasonSource !== null && trim($anomalyReasonSource) !== ''
                        ? trim($anomalyReasonSource)
                        : '借用归还发现损坏',
                    'created_by' => (int) $admin->id,
                    'processed_by' => null,
                    'processed_at' => null,
                    'processing_note' => null,
                ]);
                $anomalyIds[] = (int) $damagedAnomaly->id;
            }

            if ($lostQty > 0) {
                $lostAnomaly = SpecimenInventoryAnomaly::query()->create([
                    'anomaly_no' => $this->generateAnomalyNo(),
                    'specimen_id' => (int) $specimen->id,
                    'borrowing_id' => (int) $borrowing->id,
                    'borrowing_return_id' => (int) $returnRecord->id,
                    'source_type' => 'borrow_return',
                    'anomaly_type' => 'lost',
                    'status' => 'registered',
                    'quantity' => $lostQty,
                    'reason' => $anomalyReasonSource !== null && trim($anomalyReasonSource) !== ''
                        ? trim($anomalyReasonSource)
                        : '借用归还发现丢失',
                    'created_by' => (int) $admin->id,
                    'processed_by' => null,
                    'processed_at' => null,
                    'processing_note' => null,
                ]);
                $anomalyIds[] = (int) $lostAnomaly->id;
            }

            $operationNos = $this->inventoryService->recordReturn(
                $specimen,
                $borrowing,
                $returnRecord,
                $admin,
                $normalQty,
                $damagedQty,
                $lostQty,
                $damagedAnomaly,
                $lostAnomaly,
                $note,
            );

            $remainingAfter = $remainingBefore - $totalReturn;
            $borrowing->status = $remainingAfter > 0 ? 'partially_returned' : 'returned';
            $borrowing->save();

            $this->operationLogService->recordBusinessOperation(
                admin: $admin,
                module: 'borrowing',
                action: 'return',
                summary: sprintf(
                    '借用申请 %s 归还验收（完好 %d、损坏 %d、丢失 %d）',
                    $borrowing->borrowing_no,
                    $normalQty,
                    $damagedQty,
                    $lostQty,
                ),
                targetType: 'specimen_borrowing',
                targetId: (int) $borrowing->id,
                detail: [
                    'borrowing_id' => (int) $borrowing->id,
                    'borrowing_no' => $borrowing->borrowing_no,
                    'return_id' => (int) $returnRecord->id,
                    'good_quantity' => $normalQty,
                    'damaged_quantity' => $damagedQty,
                    'lost_quantity' => $lostQty,
                    'remaining_quantity' => max(0, $remainingAfter),
                    'status' => $borrowing->status,
                    'anomaly_ids' => $anomalyIds,
                    'operation_nos' => $operationNos,
                ],
            );

            return $borrowing->refresh();
        });

        if ($borrowing->status === 'returned') {
            $this->notifySafely('return_completed', $borrowing);
        }

        return $borrowing;
    }

    /**
     * A-BRW-03: Get a short-lived signed download URL for a borrowing attachment.
     *
     * @return array<string, mixed>
     */
    public function getAttachmentSignedUrl(AdminUser $admin, int $borrowingId, int $attachmentId): array
    {
        $attachment = SpecimenBorrowingAttachment::query()
            ->whereKey($attachmentId)
            ->where('borrowing_id', $borrowingId)
            ->first();

        if (! $attachment instanceof SpecimenBorrowingAttachment) {
            throw $this->error(40401, '附件不存在');
        }

        $ttlMinutes = (int) config('museum.private_url_ttl_minutes', 10);
        if ($ttlMinutes <= 0) {
            $ttlMinutes = 10;
        }

        $downloadUrl = URL::temporarySignedRoute(
            'api.v1.private.borrowing-attachments.download',
            now()->addMinutes($ttlMinutes),
            ['attachment' => $attachment->id],
        );

        return [
            'id' => (int) $attachment->id,
            'original_name' => $attachment->original_name,
            'mime_type' => $attachment->mime_type,
            'file_size_bytes' => (int) $attachment->file_size_bytes,
            'download_url' => $downloadUrl,
            'expires_in' => $ttlMinutes * 60,
        ];
    }

    private function findBorrowing(int $borrowingId): SpecimenBorrowing
    {
        $borrowing = SpecimenBorrowing::query()->whereKey($borrowingId)->first();

        if (! $borrowing instanceof SpecimenBorrowing) {
            throw $this->error(40401, '借用申请不存在');
        }

        return $borrowing;
    }

    private function lockBorrowing(int $borrowingId): SpecimenBorrowing
    {
        $borrowing = SpecimenBorrowing::query()
            ->whereKey($borrowingId)
            ->lockForUpdate()
            ->first();

        if (! $borrowing instanceof SpecimenBorrowing) {
            throw $this->error(40401, '借用申请不存在');
        }

        return $borrowing;
    }

    private function generateBorrowingNo(): string
    {
        $date = now()->format('Ymd');

        for ($i = 0; $i < 20; $i++) {
            $candidate = sprintf('BRW-%s-%02d', $date, random_int(1, 99));
            $exists = SpecimenBorrowing::query()
                ->where('borrowing_no', $candidate)
                ->exists();

            if (! $exists) {
                return $candidate;
            }
        }

        return sprintf('BRW-%s-%s', $date, strtoupper(bin2hex(random_bytes(4))));
    }

    private function generateAnomalyNo(): string
    {
        $date = now()->format('Ymd');

        for ($i = 0; $i < 20; $i++) {
            $candidate = sprintf('ABN-%s-%04d', $date, random_int(0, 9999));
            $exists = SpecimenInventoryAnomaly::query()
                ->where('anomaly_no', $candidate)
                ->exists();

            if (! $exists) {
                return $candidate;
            }
        }

        return sprintf('ABN-%s-%s', $date, strtoupper(bin2hex(random_bytes(4))));
    }

    private function deleteStoredAttachmentFile(string $path): void
    {
        foreach (['deletePrivateAttachment', 'deletePrivateFile', 'delete'] as $method) {
            if (method_exists($this->mediaStorageService, $method)) {
                try {
                    $this->mediaStorageService->{$method}($path);

                    return;
                } catch (Throwable) {
                    // Fall through to the next available deletion strategy.
                }
            }
        }

        try {
            $disk = (string) config('museum.private_disk', 'local');
            Storage::disk($disk)->delete($path);
        } catch (Throwable) {
            // Metadata deletion proceeds even if the stored file is already gone.
        }
    }

    private function notifySafely(string $event, SpecimenBorrowing $borrowing): void
    {
        try {
            [$title, $content] = match ($event) {
                'borrowing_approved' => [
                    '标本借用申请已通过',
                    sprintf('您的标本借用申请（%s）已审核通过，请按约定时间前往标本馆办理借出手续。', $borrowing->borrowing_no),
                ],
                'borrowing_rejected' => [
                    '标本借用申请未通过',
                    sprintf('您的标本借用申请（%s）未通过审核：%s', $borrowing->borrowing_no, $borrowing->review_note ?: '请查看审核说明'),
                ],
                'return_completed' => [
                    '标本归还已完成',
                    sprintf('您的标本借用申请（%s）已完成全部归还验收，感谢配合。', $borrowing->borrowing_no),
                ],
                default => ['', ''],
            };

            if ($title === '') {
                return;
            }

            $this->notificationService->sendForBorrowing(
                userId: (int) $borrowing->user_id,
                borrowingId: (int) $borrowing->id,
                notificationType: $event,
                title: $title,
                content: $content,
                dedupKey: sprintf('borrowing:%d:%s', (int) $borrowing->id, $event),
            );
        } catch (Throwable) {
            // Notification failure must not roll back or fail the business operation.
        }
    }

    /**
     * @param  array<string, mixed>|null  $data
     */
    private function error(int $code, string $message, ?array $data = null): ApiException
    {
        $errorCode = ErrorCode::from($code);

        return $data === null
            ? ApiException::fromCode($errorCode, $message)
            : ApiException::fromCode($errorCode, $message, $data);
    }
}
