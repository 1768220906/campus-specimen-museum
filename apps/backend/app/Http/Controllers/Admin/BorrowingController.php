<?php

namespace App\Http\Controllers\Admin;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\AdminUser;
use App\Models\Specimen;
use App\Models\SpecimenBorrowing;
use App\Models\SpecimenBorrowingAttachment;
use App\Models\SpecimenBorrowingLend;
use App\Models\SpecimenBorrowingReturn;
use App\Models\SpecimenInventoryAnomaly;
use App\Models\SpecimenInventoryLog;
use App\Services\BorrowingService;
use App\Services\IdempotencyService;
use App\Support\ApiResponse;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Validation\Rule;
use Throwable;

class BorrowingController extends Controller
{
    private const STATUSES = [
        'pending_review',
        'pending_lend',
        'borrowed',
        'partially_returned',
        'returned',
        'rejected',
        'cancelled',
    ];

    private const STATUS_LABELS = [
        'pending_review' => '待审核',
        'pending_lend' => '待借出',
        'borrowed' => '借用中',
        'partially_returned' => '部分归还',
        'returned' => '已归还',
        'rejected' => '已拒绝',
        'cancelled' => '已取消',
    ];

    public function __construct(
        private readonly BorrowingService $borrowings,
        private readonly IdempotencyService $idempotency,
    ) {}

    /**
     * A-BRW-01 借用申请列表
     * GET /api/v1/admin/borrowings
     */
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'status' => [
                'nullable',
                'string',
                'max:200',
                function (string $attribute, mixed $value, Closure $fail): void {
                    foreach (explode(',', (string) $value) as $token) {
                        $token = trim($token);
                        if ($token !== '' && ! in_array($token, self::STATUSES, true)) {
                            $fail('状态参数不合法');

                            return;
                        }
                    }
                },
            ],
            'overdue' => ['nullable', Rule::in(['0', '1', 0, 1])],
            'keyword' => ['nullable', 'string', 'max:100'],
            'specimen_id' => ['nullable', 'integer', 'min:1'],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1', 'max:100'],
            'sort_by' => ['nullable', 'string', Rule::in(['created_at', 'expected_return_date'])],
            'sort_order' => ['nullable', 'string', Rule::in(['asc', 'desc'])],
        ]);

        $query = SpecimenBorrowing::query()
            ->with(['specimen', 'user', 'lends', 'returns']);

        $statuses = array_values(array_filter(
            array_map('trim', explode(',', (string) ($validated['status'] ?? ''))),
            static fn (string $status): bool => $status !== '',
        ));
        if ($statuses !== []) {
            $query->whereIn('status', $statuses);
        }

        if (isset($validated['specimen_id'])) {
            $query->where('specimen_id', (int) $validated['specimen_id']);
        }

        $keyword = trim((string) ($validated['keyword'] ?? ''));
        if ($keyword !== '') {
            $pattern = '%'.$keyword.'%';
            $query->where(static function ($builder) use ($pattern): void {
                $builder->where('borrowing_no', 'like', $pattern)
                    ->orWhere('contact_name', 'like', $pattern)
                    ->orWhereHas('user', static function ($userQuery) use ($pattern): void {
                        $userQuery->where('real_name', 'like', $pattern)
                            ->orWhere('nickname', 'like', $pattern)
                            ->orWhere('phone', 'like', $pattern);
                    });
            });
        }

        if ((string) ($validated['overdue'] ?? '') === '1') {
            $query->whereIn('status', ['borrowed', 'partially_returned'])
                ->where('expected_return_date', '<', now()->toDateString())
                ->whereRaw(
                    '(SELECT COALESCE(SUM(l.actual_quantity), 0) FROM specimen_borrowing_lends l WHERE l.borrowing_id = specimen_borrowings.id)'
                    .' - (SELECT COALESCE(SUM(r.good_quantity + r.damaged_quantity + r.lost_quantity), 0) FROM specimen_borrowing_returns r WHERE r.borrowing_id = specimen_borrowings.id) > 0',
                );
        }

        $sortBy = (string) ($validated['sort_by'] ?? 'created_at');
        $sortOrder = strtolower((string) ($validated['sort_order'] ?? 'desc'));
        $page = (int) ($validated['page'] ?? 1);
        $pageSize = (int) ($validated['page_size'] ?? 20);

        $paginator = $query
            ->orderBy($sortBy, $sortOrder)
            ->orderBy('id', $sortOrder)
            ->paginate($pageSize, ['*'], 'page', $page);

        return ApiResponse::paginated(
            $paginator,
            fn (SpecimenBorrowing $borrowing): array => $this->serializeAdminListItem($borrowing),
        );
    }

    /**
     * A-BRW-02 借用申请详情
     * GET /api/v1/admin/borrowings/{id}
     */
    public function show(int $id): JsonResponse
    {
        $borrowing = SpecimenBorrowing::query()
            ->with([
                'user',
                'specimen',
                'reviewer',
                'cancelledByAdmin',
                'attachments' => static function ($query): void {
                    $query->orderBy('uploaded_at')->orderBy('id');
                },
                'lends' => static function ($query): void {
                    $query->with('handler')->orderBy('id');
                },
                'returns' => static function ($query): void {
                    $query->with('acceptor')->orderBy('returned_at')->orderBy('id');
                },
                'inventoryLogs' => static function ($query): void {
                    $query->orderBy('id');
                },
            ])
            ->find($id);

        if (! $borrowing instanceof SpecimenBorrowing) {
            throw ApiException::fromCode(ErrorCode::NOT_FOUND, '借用申请不存在');
        }

        $anomalies = SpecimenInventoryAnomaly::query()
            ->where('borrowing_id', (int) $borrowing->id)
            ->orderBy('id')
            ->get();

        $lendRecord = $borrowing->lends->first();
        $actualQuantity = (int) $borrowing->lends->sum(
            static fn ($lend): int => (int) $lend->actual_quantity,
        );
        $returnedQuantity = $this->returnedQuantity($borrowing);
        $remainingQuantity = max(0, $actualQuantity - $returnedQuantity);
        $isOverdue = $this->isOverdue($borrowing, $remainingQuantity);

        $specimen = $borrowing->specimen;
        $user = $borrowing->user;

        $userPayload = $user !== null ? [
            'id' => (int) $user->id,
            'real_name' => $user->real_name,
            'nickname' => $user->nickname,
            'phone' => $user->phone,
            'identity_type' => $user->identity_type,
            'student_staff_no' => $user->student_staff_no,
            'college' => $user->college,
        ] : null;

        return ApiResponse::success([
            'id' => (int) $borrowing->id,
            'borrowing_no' => $borrowing->borrowing_no,
            'status' => $borrowing->status,
            'status_label' => $this->statusLabel($borrowing->status),
            'is_overdue' => $isOverdue,
            'request_quantity' => (int) $borrowing->request_quantity,
            'actual_quantity' => $actualQuantity,
            'returned_quantity' => $returnedQuantity,
            'remaining_quantity' => $remainingQuantity,
            'purpose_type' => $borrowing->purpose_type,
            'purpose_detail' => $borrowing->purpose_detail,
            'planned_borrow_date' => $borrowing->planned_borrow_date?->format('Y-m-d'),
            'expected_return_date' => $borrowing->expected_return_date?->format('Y-m-d'),
            'contact_name' => $borrowing->contact_name,
            'contact_phone' => $borrowing->contact_phone,
            'user' => $userPayload,
            'applicant_name' => $user?->real_name ?: ($user?->nickname ?: $borrowing->contact_name),
            'specimen' => $specimen !== null ? [
                'id' => (int) $specimen->id,
                'specimen_code' => $specimen->specimen_code,
                'name' => $specimen->name,
            ] : null,
            'review' => [
                'reviewer_name' => $borrowing->reviewer?->name,
                'reviewed_at' => $borrowing->reviewed_at?->toIso8601String(),
                'review_note' => $borrowing->review_note,
            ],
            'cancellation' => [
                'cancelled_by_type' => $borrowing->cancelled_by_type,
                'cancelled_by_admin_name' => $borrowing->cancelledByAdmin?->name,
                'cancelled_at' => $borrowing->cancelled_at?->toIso8601String(),
                'cancel_reason' => $borrowing->cancel_reason,
            ],
            'attachments' => $borrowing->attachments->map(fn (SpecimenBorrowingAttachment $attachment): array => [
                'id' => (int) $attachment->id,
                'original_name' => $attachment->original_name,
                'mime_type' => $attachment->mime_type,
                'file_size_bytes' => (int) $attachment->file_size_bytes,
                'uploaded_at' => $attachment->uploaded_at?->toIso8601String(),
                'download_url' => $this->attachmentDownloadUrl($attachment),
            ])->values()->all(),
            'lend' => $lendRecord !== null ? [
                'id' => (int) $lendRecord->id,
                'actual_quantity' => (int) $lendRecord->actual_quantity,
                'lent_at' => $lendRecord->lent_at?->toIso8601String(),
                'handler_name' => $lendRecord->handler?->name,
                'remark' => $lendRecord->remark,
            ] : null,
            'returns' => $borrowing->returns->map(static fn ($return): array => [
                'id' => (int) $return->id,
                'returned_at' => $return->returned_at?->toIso8601String(),
                'good_quantity' => (int) $return->good_quantity,
                'damaged_quantity' => (int) $return->damaged_quantity,
                'lost_quantity' => (int) $return->lost_quantity,
                'anomaly_note' => $return->anomaly_note,
                'acceptor_name' => $return->acceptor?->name,
            ])->values()->all(),
            'anomalies' => $anomalies->map(static fn (SpecimenInventoryAnomaly $anomaly): array => [
                'id' => (int) $anomaly->id,
                'anomaly_no' => $anomaly->anomaly_no,
                'anomaly_type' => $anomaly->anomaly_type,
                'status' => $anomaly->status,
                'quantity' => (int) $anomaly->quantity,
                'reason' => $anomaly->reason,
            ])->values()->all(),
            'inventory_logs' => $borrowing->inventoryLogs->map(static fn ($log): array => [
                'operation_no' => $log->operation_no,
                'balance_type' => $log->balance_type,
                'change_type' => $log->change_type,
                'quantity_delta' => (int) $log->quantity_delta,
                'before_quantity' => (int) $log->before_quantity,
                'after_quantity' => (int) $log->after_quantity,
            ])->values()->all(),
            'created_at' => $borrowing->created_at?->toIso8601String(),
            'updated_at' => $borrowing->updated_at?->toIso8601String(),
        ]);
    }

    /**
     * A-BRW-03 查看借用证明附件（元数据 + 临时签名 URL）
     * GET /api/v1/admin/borrowings/{id}/attachments/{attachmentId}
     */
    public function attachmentUrl(Request $request, int $id, int $attachmentId): JsonResponse
    {
        $admin = $this->requireAdmin($request);

        return ApiResponse::success(
            $this->borrowings->getAttachmentSignedUrl($admin, $id, $attachmentId),
        );
    }

    /**
     * Alias for A-BRW-03.
     */
    public function showAttachment(Request $request, int $id, int $attachmentId): JsonResponse
    {
        return $this->attachmentUrl($request, $id, $attachmentId);
    }

    /**
     * A-BRW-04 借用审核通过
     * POST /api/v1/admin/borrowings/{id}/approve
     */
    public function approve(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'review_note' => ['nullable', 'string', 'max:1000'],
        ]);

        $admin = $this->requireAdmin($request);

        $borrowing = $this->borrowings->review(
            $admin,
            $id,
            'approve',
            $validated['review_note'] ?? null,
        );

        return ApiResponse::success($this->serializeReviewResult($borrowing));
    }

    /**
     * A-BRW-05 借用审核拒绝
     * POST /api/v1/admin/borrowings/{id}/reject
     */
    public function reject(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'review_note' => ['required', 'string', 'max:1000'],
        ], [
            'review_note.required' => '拒绝原因必填',
        ]);

        $admin = $this->requireAdmin($request);

        $borrowing = $this->borrowings->review(
            $admin,
            $id,
            'reject',
            (string) $validated['review_note'],
        );

        return ApiResponse::success($this->serializeReviewResult($borrowing));
    }

    /**
     * 审核申请（通过/拒绝），调用 BorrowingService::review。
     * POST /api/v1/admin/borrowings/{id}/review
     */
    public function review(Request $request, int $id, ?string $decision = null): JsonResponse
    {
        $validated = $request->validate([
            'decision' => ['nullable', 'string'],
            'action' => ['nullable', 'string'],
            'review_note' => ['nullable', 'string', 'max:1000'],
        ]);

        if ($decision === null || trim($decision) === '') {
            $decision = $validated['decision'] ?? $validated['action'] ?? null;
        }

        if ($decision === null || trim((string) $decision) === '') {
            $path = strtolower(trim($request->path(), '/'));
            if (str_ends_with($path, '/approve')) {
                $decision = 'approve';
            } elseif (str_ends_with($path, '/reject')) {
                $decision = 'reject';
            } elseif ($request->has('approved')) {
                $decision = $request->boolean('approved') ? 'approve' : 'reject';
            }
        }

        if (! is_string($decision) || trim($decision) === '') {
            throw ApiException::fromCode(ErrorCode::VALIDATION_FAILED, '审核结果不合法');
        }

        $admin = $this->requireAdmin($request);

        $borrowing = $this->borrowings->review(
            $admin,
            $id,
            $decision,
            $validated['review_note'] ?? null,
        );

        return ApiResponse::success($this->serializeReviewResult($borrowing));
    }

    /**
     * A-BRW-06 后台取消借用申请
     * POST /api/v1/admin/borrowings/{id}/cancel
     */
    public function cancel(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'cancel_reason' => ['required', 'string', 'max:1000'],
        ], [
            'cancel_reason.required' => '取消原因不能为空',
        ]);

        $admin = $this->requireAdmin($request);

        $borrowing = $this->borrowings->cancelByAdmin(
            $admin,
            $id,
            (string) $validated['cancel_reason'],
        );

        return ApiResponse::success([
            'id' => (int) $borrowing->id,
            'status' => $borrowing->status,
            'status_label' => $this->statusLabel($borrowing->status),
            'stock_changed' => false,
            'cancelled_at' => $borrowing->cancelled_at?->toIso8601String(),
            'cancel_reason' => $borrowing->cancel_reason,
        ]);
    }

    /**
     * 借用申请借出记录列表
     * GET /api/v1/admin/borrowings/{id}/lends
     */
    public function lends(int $id): JsonResponse
    {
        $borrowing = SpecimenBorrowing::query()->find($id);
        if (! $borrowing instanceof SpecimenBorrowing) {
            throw ApiException::fromCode(ErrorCode::NOT_FOUND, '借用申请不存在');
        }

        $lends = SpecimenBorrowingLend::query()
            ->with('handler')
            ->where('borrowing_id', (int) $borrowing->id)
            ->orderBy('id')
            ->get();

        return ApiResponse::success([
            'borrowing_id' => (int) $borrowing->id,
            'items' => $lends->map(static fn (SpecimenBorrowingLend $lend): array => [
                'id' => (int) $lend->id,
                'borrowing_id' => (int) $lend->borrowing_id,
                'actual_quantity' => (int) $lend->actual_quantity,
                'lent_at' => $lend->lent_at?->toIso8601String(),
                'handled_by' => (int) $lend->handled_by,
                'handler_name' => $lend->handler?->name,
                'remark' => $lend->remark,
                'created_at' => $lend->created_at?->toIso8601String(),
            ])->values()->all(),
        ]);
    }

    /**
     * A-BRW-07 实际借出登记
     * POST /api/v1/admin/borrowings/{id}/lend
     */
    public function lend(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'actual_quantity' => ['required', 'integer'],
            'lent_at' => ['required', 'date'],
            'remark' => ['nullable', 'string', 'max:1000'],
        ]);

        $admin = $this->requireAdmin($request);

        return $this->idempotency->execute(
            $request,
            'admin',
            (int) $admin->id,
            function () use ($admin, $id, $validated): JsonResponse {
                $borrowing = $this->borrowings->lend(
                    $admin,
                    $id,
                    (int) $validated['actual_quantity'],
                    $validated['remark'] ?? null,
                );

                return ApiResponse::success($this->serializeLendResult($borrowing));
            },
        );
    }

    /**
     * A-BRW-08 归还验收（部分/全部、完好/损坏/丢失）
     * POST /api/v1/admin/borrowings/{id}/returns
     */
    public function acceptReturn(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'good_quantity' => ['required', 'integer'],
            'damaged_quantity' => ['required', 'integer'],
            'lost_quantity' => ['required', 'integer'],
            'returned_at' => ['required', 'date'],
            'anomaly_note' => ['nullable', 'string', 'max:1000'],
            'note' => ['nullable', 'string', 'max:1000'],
        ]);

        $admin = $this->requireAdmin($request);

        return $this->idempotency->execute(
            $request,
            'admin',
            (int) $admin->id,
            function () use ($admin, $id, $validated): JsonResponse {
                $borrowing = $this->borrowings->acceptReturn(
                    $admin,
                    $id,
                    (int) $validated['good_quantity'],
                    (int) $validated['damaged_quantity'],
                    (int) $validated['lost_quantity'],
                    $validated['anomaly_note'] ?? null,
                    $validated['note'] ?? null,
                );

                return ApiResponse::success($this->serializeAcceptReturnResult($borrowing));
            },
        );
    }

    /**
     * Alias for A-BRW-08.
     */
    public function storeReturn(Request $request, int $id): JsonResponse
    {
        return $this->acceptReturn($request, $id);
    }

    /**
     * Private signed attachment download.
     * GET /api/v1/private/borrowing-attachments/{attachment}?signature=...
     */
    public function downloadSignedAttachment(Request $request, int $attachment)
    {
        if (! $request->hasValidSignature()) {
            abort(403);
        }

        $att = SpecimenBorrowingAttachment::query()->find($attachment);
        if (! $att instanceof SpecimenBorrowingAttachment) {
            abort(404);
        }

        $disk = Storage::disk((string) config('museum.private_disk', 'local'));
        if (! $disk->exists($att->file_path)) {
            abort(404);
        }

        return $disk->response($att->file_path, $att->original_name);
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeAdminListItem(SpecimenBorrowing $borrowing): array
    {
        $specimen = $borrowing->specimen;
        $user = $borrowing->user;
        $actualQuantity = (int) $borrowing->lends->sum(
            static fn ($lend): int => (int) $lend->actual_quantity,
        );
        $returnedQuantity = $this->returnedQuantity($borrowing);
        $remainingQuantity = max(0, $actualQuantity - $returnedQuantity);

        return [
            'id' => (int) $borrowing->id,
            'borrowing_no' => $borrowing->borrowing_no,
            'specimen_id' => (int) $borrowing->specimen_id,
            'specimen_name' => $specimen?->name,
            'specimen_code' => $specimen?->specimen_code,
            'applicant_name' => $user?->real_name ?: ($user?->nickname ?: $borrowing->contact_name),
            'request_quantity' => (int) $borrowing->request_quantity,
            'actual_quantity' => $actualQuantity,
            'returned_quantity' => $returnedQuantity,
            'remaining_quantity' => $remainingQuantity,
            'status' => $borrowing->status,
            'status_label' => $this->statusLabel($borrowing->status),
            'is_overdue' => $this->isOverdue($borrowing, $remainingQuantity),
            'expected_return_date' => $borrowing->expected_return_date?->format('Y-m-d'),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeReviewResult(SpecimenBorrowing $borrowing): array
    {
        return [
            'id' => (int) $borrowing->id,
            'borrowing_no' => $borrowing->borrowing_no,
            'status' => $borrowing->status,
            'status_label' => $this->statusLabel($borrowing->status),
            'stock_deducted' => false,
            'reviewed_at' => $borrowing->reviewed_at?->toIso8601String(),
            'review_note' => $borrowing->review_note,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeLendResult(SpecimenBorrowing $borrowing): array
    {
        $lend = SpecimenBorrowingLend::query()
            ->where('borrowing_id', (int) $borrowing->id)
            ->orderByDesc('id')
            ->first();

        $specimen = Specimen::query()->find((int) $borrowing->specimen_id);

        $logs = $lend instanceof SpecimenBorrowingLend
            ? SpecimenInventoryLog::query()
                ->where('borrowing_lend_id', (int) $lend->id)
                ->orderBy('id')
                ->get()
            : collect();

        return [
            'borrowing_id' => (int) $borrowing->id,
            'lend_id' => $lend instanceof SpecimenBorrowingLend ? (int) $lend->id : null,
            'actual_quantity' => $lend instanceof SpecimenBorrowingLend ? (int) $lend->actual_quantity : 0,
            'status' => $borrowing->status,
            'status_label' => $this->statusLabel($borrowing->status),
            'operation_no' => $logs->first()?->operation_no,
            'total_quantity' => (int) ($specimen?->total_quantity ?? 0),
            'available_quantity' => (int) ($specimen?->available_quantity ?? 0),
            'borrowed_quantity' => (int) ($specimen?->borrowed_quantity ?? 0),
            'abnormal_pending_quantity' => (int) ($specimen?->abnormal_pending_quantity ?? 0),
            'logs_written' => $logs->count(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeAcceptReturnResult(SpecimenBorrowing $borrowing): array
    {
        $lend = SpecimenBorrowingLend::query()
            ->where('borrowing_id', (int) $borrowing->id)
            ->orderByDesc('id')
            ->first();

        $actualQuantity = $lend instanceof SpecimenBorrowingLend ? (int) $lend->actual_quantity : 0;

        $returns = SpecimenBorrowingReturn::query()
            ->where('borrowing_id', (int) $borrowing->id)
            ->orderBy('id')
            ->get();

        $returnedQuantity = (int) $returns->sum(
            static fn (SpecimenBorrowingReturn $return): int => (int) $return->good_quantity
                + (int) $return->damaged_quantity
                + (int) $return->lost_quantity,
        );

        /** @var SpecimenBorrowingReturn|null $latestReturn */
        $latestReturn = $returns->last();

        $anomalyIds = $latestReturn instanceof SpecimenBorrowingReturn
            ? SpecimenInventoryAnomaly::query()
                ->where('borrowing_return_id', (int) $latestReturn->id)
                ->orderBy('id')
                ->pluck('id')
                ->map(static fn ($id): int => (int) $id)
                ->all()
            : [];

        $operationNos = $latestReturn instanceof SpecimenBorrowingReturn
            ? SpecimenInventoryLog::query()
                ->where('borrowing_return_id', (int) $latestReturn->id)
                ->orderBy('id')
                ->pluck('operation_no')
                ->unique()
                ->values()
                ->all()
            : [];

        $specimen = Specimen::query()->find((int) $borrowing->specimen_id);

        return [
            'borrowing_id' => (int) $borrowing->id,
            'return_id' => $latestReturn instanceof SpecimenBorrowingReturn ? (int) $latestReturn->id : null,
            'good_quantity' => $latestReturn instanceof SpecimenBorrowingReturn ? (int) $latestReturn->good_quantity : 0,
            'damaged_quantity' => $latestReturn instanceof SpecimenBorrowingReturn ? (int) $latestReturn->damaged_quantity : 0,
            'lost_quantity' => $latestReturn instanceof SpecimenBorrowingReturn ? (int) $latestReturn->lost_quantity : 0,
            'remaining_quantity' => max(0, $actualQuantity - $returnedQuantity),
            'status' => $borrowing->status,
            'status_label' => $this->statusLabel($borrowing->status),
            'anomaly_ids' => array_values($anomalyIds),
            'operation_nos' => array_values($operationNos),
            'stock' => [
                'total_quantity' => (int) ($specimen?->total_quantity ?? 0),
                'available_quantity' => (int) ($specimen?->available_quantity ?? 0),
                'borrowed_quantity' => (int) ($specimen?->borrowed_quantity ?? 0),
                'abnormal_pending_quantity' => (int) ($specimen?->abnormal_pending_quantity ?? 0),
            ],
        ];
    }

    private function returnedQuantity(SpecimenBorrowing $borrowing): int
    {
        return (int) $borrowing->returns->sum(
            static fn ($return): int => (int) $return->good_quantity
                + (int) $return->damaged_quantity
                + (int) $return->lost_quantity,
        );
    }

    private function isOverdue(SpecimenBorrowing $borrowing, int $remainingQuantity): bool
    {
        if (! in_array($borrowing->status, ['borrowed', 'partially_returned'], true)) {
            return false;
        }

        if ($remainingQuantity <= 0 || $borrowing->expected_return_date === null) {
            return false;
        }

        return $borrowing->expected_return_date->copy()->startOfDay()->lt(now()->startOfDay());
    }

    private function statusLabel(?string $status): string
    {
        if ($status === null) {
            return '';
        }

        return self::STATUS_LABELS[$status] ?? $status;
    }

    private function attachmentDownloadUrl(SpecimenBorrowingAttachment $attachment): ?string
    {
        try {
            if (! Route::has('api.v1.private.borrowing-attachments.download')) {
                return null;
            }

            $ttlMinutes = (int) config('museum.private_url_ttl_minutes', 10);
            if ($ttlMinutes <= 0) {
                $ttlMinutes = 10;
            }

            return URL::temporarySignedRoute(
                'api.v1.private.borrowing-attachments.download',
                now()->addMinutes($ttlMinutes),
                ['attachment' => (int) $attachment->id],
            );
        } catch (Throwable) {
            return null;
        }
    }

    private function requireAdmin(Request $request): AdminUser
    {
        $admin = $request->user();
        if ($admin instanceof AdminUser) {
            return $admin;
        }

        try {
            $admin = $request->user('admin');
        } catch (Throwable) {
            $admin = null;
        }

        if ($admin instanceof AdminUser) {
            return $admin;
        }

        throw ApiException::fromCode(ErrorCode::UNAUTHENTICATED);
    }
}
