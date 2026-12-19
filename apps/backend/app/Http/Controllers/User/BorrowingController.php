<?php

namespace App\Http\Controllers\User;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\SpecimenBorrowing;
use App\Models\SpecimenBorrowingAttachment;
use App\Models\SpecimenInventoryAnomaly;
use App\Models\User;
use App\Services\BorrowingService;
use App\Services\IdempotencyService;
use App\Support\ApiResponse;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Route;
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
     * U-BRW-01 提交标本借用申请
     * POST /api/v1/borrowings
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'specimen_id' => ['required', 'integer', 'min:1'],
            'request_quantity' => ['required', 'integer', 'min:1'],
            'purpose_type' => ['required', 'string', Rule::in(['teaching', 'research', 'campus_display', 'other'])],
            'purpose_detail' => ['nullable', 'string', 'max:1000'],
            'planned_borrow_date' => ['required', 'date', 'after_or_equal:today'],
            'expected_return_date' => ['required', 'date', 'after_or_equal:planned_borrow_date'],
            'contact_name' => ['required', 'string', 'max:50'],
            'contact_phone' => ['required', 'string', 'max:20'],
        ]);

        $user = $this->requireUser($request);

        return $this->idempotency->execute(
            $request,
            'user',
            (int) $user->id,
            function () use ($user, $validated): JsonResponse {
                $borrowing = $this->borrowings->submit($user, $validated);

                return ApiResponse::success([
                    'id' => (int) $borrowing->id,
                    'borrowing_no' => $borrowing->borrowing_no,
                    'specimen_id' => (int) $borrowing->specimen_id,
                    'request_quantity' => (int) $borrowing->request_quantity,
                    'status' => $borrowing->status,
                    'status_label' => $this->statusLabel($borrowing->status),
                    'stock_deducted' => false,
                ]);
            },
        );
    }

    /**
     * U-BRW-02 上传借用证明材料
     * POST /api/v1/borrowings/{id}/attachments
     */
    public function uploadAttachment(Request $request, int $id): JsonResponse
    {
        $request->validate([
            'file' => ['required', 'file'],
        ]);

        $user = $this->requireUser($request);

        /** @var UploadedFile $file */
        $file = $request->file('file');
        $attachment = $this->borrowings->uploadAttachment($user, $id, $file);

        return ApiResponse::success([
            'id' => (int) $attachment->id,
            'borrowing_id' => (int) $attachment->borrowing_id,
            'original_name' => $attachment->original_name,
            'mime_type' => $attachment->mime_type,
            'file_size_bytes' => (int) $attachment->file_size_bytes,
            'uploaded_at' => $attachment->uploaded_at?->toIso8601String(),
        ]);
    }

    /**
     * U-BRW-03 删除借用证明材料
     * DELETE /api/v1/borrowings/{id}/attachments/{attachmentId}
     */
    public function deleteAttachment(Request $request, int $id, int $attachmentId): JsonResponse
    {
        $user = $this->requireUser($request);

        $this->borrowings->deleteAttachment($user, $id, $attachmentId);

        return ApiResponse::success([
            'id' => $attachmentId,
            'deleted' => true,
        ]);
    }

    /**
     * U-BRW-04 我的标本借用列表
     * GET /api/v1/user/borrowings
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
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1', 'max:100'],
            'sort_by' => ['nullable', 'string', Rule::in(['created_at', 'expected_return_date'])],
            'sort_order' => ['nullable', 'string', Rule::in(['asc', 'desc'])],
        ]);

        $user = $this->requireUser($request);

        $query = SpecimenBorrowing::query()
            ->with(['specimen', 'lends', 'returns'])
            ->where('user_id', (int) $user->id);

        $statuses = array_values(array_filter(
            array_map('trim', explode(',', (string) ($validated['status'] ?? ''))),
            static fn (string $status): bool => $status !== '',
        ));
        if ($statuses !== []) {
            $query->whereIn('status', $statuses);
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
            fn (SpecimenBorrowing $borrowing): array => $this->serializeUserListItem($borrowing),
        );
    }

    /**
     * U-BRW-05 获取借用详情与相关记录
     * GET /api/v1/borrowings/{id}
     */
    public function show(Request $request, int $id): JsonResponse
    {
        $user = $this->requireUser($request);

        $borrowing = SpecimenBorrowing::query()
            ->with([
                'specimen',
                'reviewer',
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

        if ((int) $borrowing->user_id !== (int) $user->id) {
            throw ApiException::fromCode(ErrorCode::RESOURCE_NOT_OWNED, '无权访问该借用申请');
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
        ]);
    }

    /**
     * U-BRW-06 用户撤回借用申请
     * POST /api/v1/borrowings/{id}/cancel
     */
    public function cancel(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'cancel_reason' => ['nullable', 'string', 'max:500'],
        ]);

        $user = $this->requireUser($request);
        $borrowing = $this->borrowings->cancelByUser(
            $user,
            $id,
            $validated['cancel_reason'] ?? null,
        );

        return ApiResponse::success([
            'id' => (int) $borrowing->id,
            'status' => $borrowing->status,
            'status_label' => $this->statusLabel($borrowing->status),
            'cancelled_at' => $borrowing->cancelled_at?->toIso8601String(),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeUserListItem(SpecimenBorrowing $borrowing): array
    {
        $specimen = $borrowing->specimen;
        $actualQuantity = (int) $borrowing->lends->sum(
            static fn ($lend): int => (int) $lend->actual_quantity,
        );
        $returnedQuantity = $this->returnedQuantity($borrowing);
        $remainingQuantity = max(0, $actualQuantity - $returnedQuantity);

        return [
            'id' => (int) $borrowing->id,
            'borrowing_no' => $borrowing->borrowing_no,
            'specimen' => $specimen !== null ? [
                'id' => (int) $specimen->id,
                'specimen_code' => $specimen->specimen_code,
                'name' => $specimen->name,
            ] : null,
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

    private function requireUser(Request $request): User
    {
        $user = $request->user('mini_user');
        if (! $user instanceof User) {
            $user = $request->user();
        }

        if (! $user instanceof User) {
            throw ApiException::fromCode(ErrorCode::UNAUTHENTICATED);
        }

        return $user;
    }
}
