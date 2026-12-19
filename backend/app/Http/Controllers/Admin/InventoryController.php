<?php

namespace App\Http\Controllers\Admin;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\AdminUser;
use App\Models\Specimen;
use App\Models\SpecimenInventoryAnomaly;
use App\Models\SpecimenInventoryLog;
use App\Services\IdempotencyService;
use App\Services\InventoryService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

class InventoryController extends Controller
{
    public function __construct(
        private readonly InventoryService $inventoryService,
        private readonly IdempotencyService $idempotencyService,
    ) {}

    /**
     * A-INV-01 标本库存列表
     * GET /api/v1/admin/inventory (perm: inventory.view)
     */
    public function index(Request $request): JsonResponse
    {
        $validated = Validator::make($request->query(), [
            'keyword' => ['nullable', 'string', 'max:120'],
            'category_id' => ['nullable', 'integer', 'min:1'],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1', 'max:100'],
        ])->validate();

        $page = (int) ($validated['page'] ?? 1);
        $pageSize = (int) ($validated['page_size'] ?? 20);

        $query = Specimen::query()->with('category');

        if (! empty($validated['keyword'])) {
            $keyword = trim((string) $validated['keyword']);
            $query->where(function ($q) use ($keyword): void {
                $q->where('specimen_code', 'like', '%'.$keyword.'%')
                    ->orWhere('name', 'like', '%'.$keyword.'%');
            });
        }

        if (! empty($validated['category_id'])) {
            $query->where('category_id', (int) $validated['category_id']);
        }

        $paginator = $query->orderBy('id')->paginate($pageSize, ['*'], 'page', $page);

        $summaryRow = Specimen::query()->selectRaw(
            'COALESCE(SUM(available_quantity), 0) AS available_sum, COALESCE(SUM(borrowed_quantity), 0) AS borrowed_sum, COALESCE(SUM(abnormal_pending_quantity), 0) AS abnormal_sum'
        )->first();

        $summary = [
            'available' => (int) ($summaryRow->available_sum ?? 0),
            'borrowed' => (int) ($summaryRow->borrowed_sum ?? 0),
            'abnormal_pending' => (int) ($summaryRow->abnormal_sum ?? 0),
        ];

        return ApiResponse::paginated(
            $paginator,
            static fn (Specimen $specimen): array => [
                'specimen_id' => (int) $specimen->id,
                'specimen_code' => $specimen->specimen_code,
                'name' => $specimen->name,
                'category_id' => (int) $specimen->category_id,
                'category_name' => $specimen->category?->name,
                'total_quantity' => (int) $specimen->total_quantity,
                'available_quantity' => (int) $specimen->available_quantity,
                'borrowed_quantity' => (int) $specimen->borrowed_quantity,
                'abnormal_pending_quantity' => (int) $specimen->abnormal_pending_quantity,
            ],
            '获取成功',
            ['summary' => $summary],
        );
    }

    /**
     * A-INV-02 标本库存详情
     * GET /api/v1/admin/inventory/{specimenId} (perm: inventory.view)
     */
    public function show(Request $request, int $specimenId): JsonResponse
    {
        $specimen = Specimen::query()->with('category')->whereKey($specimenId)->first();
        if (! $specimen instanceof Specimen) {
            throw ApiException::fromCode(ErrorCode::NOT_FOUND, '标本不存在');
        }

        $total = (int) $specimen->total_quantity;
        $available = (int) $specimen->available_quantity;
        $borrowed = (int) $specimen->borrowed_quantity;
        $abnormal = (int) $specimen->abnormal_pending_quantity;

        $pendingAnomalyCount = SpecimenInventoryAnomaly::query()
            ->where('specimen_id', $specimenId)
            ->where('status', 'pending_repair')
            ->count();

        $recentLogs = SpecimenInventoryLog::query()
            ->where('specimen_id', $specimenId)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(10)
            ->get()
            ->map(static fn (SpecimenInventoryLog $log): array => [
                'id' => (int) $log->id,
                'operation_no' => $log->operation_no,
                'balance_type' => $log->balance_type,
                'change_type' => $log->change_type,
                'quantity_delta' => (int) $log->quantity_delta,
                'before_quantity' => (int) $log->before_quantity,
                'after_quantity' => (int) $log->after_quantity,
                'created_at' => $log->created_at?->toIso8601String(),
            ])
            ->values()
            ->all();

        return ApiResponse::success([
            'specimen_id' => (int) $specimen->id,
            'specimen_code' => $specimen->specimen_code,
            'name' => $specimen->name,
            'category_id' => (int) $specimen->category_id,
            'category_name' => $specimen->category?->name,
            'storage_location' => $specimen->storage_location,
            'total_quantity' => $total,
            'available_quantity' => $available,
            'borrowed_quantity' => $borrowed,
            'abnormal_pending_quantity' => $abnormal,
            'invariant_ok' => $total === $available + $borrowed + $abnormal,
            'pending_anomaly_count' => (int) $pendingAnomalyCount,
            'recent_logs' => $recentLogs,
        ]);
    }

    /**
     * A-INV-03 新增入库登记
     * POST /api/v1/admin/inventory/inbound (perm: inventory.inbound)
     */
    public function inbound(Request $request): JsonResponse
    {
        $admin = $this->admin($request);

        $validated = Validator::make($request->all(), [
            'specimen_id' => ['required', 'integer', 'min:1'],
            'quantity' => ['required', 'integer', 'min:1'],
            'storage_location' => ['nullable', 'string', 'max:255'],
            'reason' => ['required', 'string', 'max:1000'],
        ], [
            'quantity.required' => '入库数量不能为空',
            'quantity.integer' => '入库数量必须为整数',
            'quantity.min' => '入库数量必须大于0',
            'reason.required' => '入库原因不能为空',
        ])->validate();

        return $this->idempotencyService->execute(
            $request,
            'admin',
            (int) $admin->id,
            function () use ($admin, $validated): JsonResponse {
                $specimenId = (int) $validated['specimen_id'];
                $quantity = (int) $validated['quantity'];
                $reason = (string) $validated['reason'];
                $storageLocation = $validated['storage_location'] ?? null;

                $result = DB::transaction(function () use ($admin, $specimenId, $quantity, $reason, $storageLocation): array {
                    $result = $this->inventoryService->inbound($admin, $specimenId, $quantity, $reason);

                    if (is_string($storageLocation) && trim($storageLocation) !== '') {
                        Specimen::query()
                            ->whereKey($specimenId)
                            ->update(['storage_location' => trim($storageLocation)]);
                        $result['storage_location'] = trim($storageLocation);
                    }

                    return $result;
                });

                return ApiResponse::success($result);
            },
        );
    }

    /**
     * A-INV-04 库存盘点调整（盘盈/盘亏/转入待修复）
     * POST /api/v1/admin/inventory/adjustments (perm: inventory.adjust)
     */
    public function adjust(Request $request): JsonResponse
    {
        $admin = $this->admin($request);

        $validated = Validator::make($request->all(), [
            'specimen_id' => ['required', 'integer', 'min:1'],
            'adjustment_type' => ['required', 'string', 'in:increase,decrease,transfer_to_abnormal'],
            'quantity' => ['required', 'integer', 'min:1'],
            'reason' => ['required', 'string', 'max:1000'],
        ], [
            'adjustment_type.in' => '调整类型必须为 increase、decrease 或 transfer_to_abnormal',
            'quantity.required' => '调整数量不能为空',
            'quantity.integer' => '调整数量必须为整数',
            'quantity.min' => '调整数量必须大于0',
            'reason.required' => '调整原因不能为空',
        ])->validate();

        return $this->idempotencyService->execute(
            $request,
            'admin',
            (int) $admin->id,
            function () use ($admin, $validated): JsonResponse {
                $result = $this->inventoryService->adjust(
                    $admin,
                    (int) $validated['specimen_id'],
                    (string) $validated['adjustment_type'],
                    (int) $validated['quantity'],
                    (string) $validated['reason'],
                );

                return ApiResponse::success($result);
            },
        );
    }

    /**
     * A-INV-05 库存流水查询
     * GET /api/v1/admin/inventory/logs (perm: inventory.view)
     */
    public function logs(Request $request): JsonResponse
    {
        $validator = Validator::make($request->query(), [
            'specimen_id' => ['nullable', 'integer', 'min:1'],
            'change_type' => ['nullable', 'string', 'in:inbound,adjust_increase,adjust_decrease,transfer_to_abnormal,borrow_out,return_good,return_damaged,return_lost,repair_completed,scrap_writeoff'],
            'balance_type' => ['nullable', 'string', 'in:total,available,borrowed,abnormal_pending'],
            'operation_no' => ['nullable', 'string', 'max:40'],
            'borrowing_id' => ['nullable', 'integer', 'min:1'],
            'borrowing_return_id' => ['nullable', 'integer', 'min:1'],
            'anomaly_id' => ['nullable', 'integer', 'min:1'],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date'],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $validator->after(function ($validator) use ($request): void {
            $from = $request->query('date_from');
            $to = $request->query('date_to');
            if (is_string($from) && trim($from) !== '' && is_string($to) && trim($to) !== '') {
                try {
                    if (Carbon::parse($from)->startOfDay()->gt(Carbon::parse($to)->startOfDay())) {
                        $validator->errors()->add('date_to', '结束日期不能早于开始日期');
                    }
                } catch (\Throwable) {
                    // Base date rules handle invalid values.
                }
            }
        });

        $validated = $validator->validate();

        $page = (int) ($validated['page'] ?? 1);
        $pageSize = (int) ($validated['page_size'] ?? 20);

        $query = SpecimenInventoryLog::query()->with(['operator', 'specimen']);

        foreach ([
            'specimen_id',
            'borrowing_id',
            'borrowing_return_id',
            'anomaly_id',
        ] as $intFilter) {
            if (isset($validated[$intFilter]) && $validated[$intFilter] !== '') {
                $query->where($intFilter, (int) $validated[$intFilter]);
            }
        }

        foreach (['change_type', 'balance_type', 'operation_no'] as $stringFilter) {
            if (isset($validated[$stringFilter]) && trim((string) $validated[$stringFilter]) !== '') {
                $query->where($stringFilter, trim((string) $validated[$stringFilter]));
            }
        }

        if (! empty($validated['date_from'])) {
            $query->where('created_at', '>=', Carbon::parse((string) $validated['date_from'])->startOfDay());
        }

        if (! empty($validated['date_to'])) {
            $query->where('created_at', '<=', Carbon::parse((string) $validated['date_to'])->endOfDay());
        }

        $paginator = $query
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($pageSize, ['*'], 'page', $page);

        return ApiResponse::paginated(
            $paginator,
            static fn (SpecimenInventoryLog $log): array => [
                'id' => (int) $log->id,
                'operation_no' => $log->operation_no,
                'specimen_id' => (int) $log->specimen_id,
                'specimen_code' => $log->specimen?->specimen_code,
                'specimen_name' => $log->specimen?->name,
                'balance_type' => $log->balance_type,
                'change_type' => $log->change_type,
                'quantity_delta' => (int) $log->quantity_delta,
                'before_quantity' => (int) $log->before_quantity,
                'after_quantity' => (int) $log->after_quantity,
                'reason' => $log->reason,
                'operator_id' => (int) $log->operator_id,
                'operator_name' => $log->operator?->name,
                'borrowing_id' => $log->borrowing_id !== null ? (int) $log->borrowing_id : null,
                'borrowing_lend_id' => $log->borrowing_lend_id !== null ? (int) $log->borrowing_lend_id : null,
                'borrowing_return_id' => $log->borrowing_return_id !== null ? (int) $log->borrowing_return_id : null,
                'anomaly_id' => $log->anomaly_id !== null ? (int) $log->anomaly_id : null,
                'created_at' => $log->created_at?->toIso8601String(),
            ],
        );
    }

    /**
     * A-INV-06 库存异常列表
     * GET /api/v1/admin/inventory/anomalies (perm: inventory.view)
     */
    public function anomalies(Request $request): JsonResponse
    {
        $validated = Validator::make($request->query(), [
            'specimen_id' => ['nullable', 'integer', 'min:1'],
            'anomaly_type' => ['nullable', 'string', 'in:damaged,lost'],
            'status' => ['nullable', 'string', 'in:pending_repair,repaired,scrapped,registered'],
            'source_type' => ['nullable', 'string', 'in:borrow_return,inventory_adjustment'],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1', 'max:100'],
        ])->validate();

        $page = (int) ($validated['page'] ?? 1);
        $pageSize = (int) ($validated['page_size'] ?? 20);

        $query = SpecimenInventoryAnomaly::query()->with(['specimen', 'creator', 'processor']);

        if (! empty($validated['specimen_id'])) {
            $query->where('specimen_id', (int) $validated['specimen_id']);
        }
        if (! empty($validated['anomaly_type'])) {
            $query->where('anomaly_type', (string) $validated['anomaly_type']);
        }
        if (! empty($validated['status'])) {
            $query->where('status', (string) $validated['status']);
        }
        if (! empty($validated['source_type'])) {
            $query->where('source_type', (string) $validated['source_type']);
        }

        $paginator = $query
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($pageSize, ['*'], 'page', $page);

        return ApiResponse::paginated(
            $paginator,
            static fn (SpecimenInventoryAnomaly $anomaly): array => [
                'id' => (int) $anomaly->id,
                'anomaly_no' => $anomaly->anomaly_no,
                'specimen_id' => (int) $anomaly->specimen_id,
                'specimen_code' => $anomaly->specimen?->specimen_code,
                'specimen_name' => $anomaly->specimen?->name,
                'anomaly_type' => $anomaly->anomaly_type,
                'status' => $anomaly->status,
                'source_type' => $anomaly->source_type,
                'quantity' => (int) $anomaly->quantity,
                'reason' => $anomaly->reason,
                'borrowing_id' => $anomaly->borrowing_id !== null ? (int) $anomaly->borrowing_id : null,
                'borrowing_return_id' => $anomaly->borrowing_return_id !== null ? (int) $anomaly->borrowing_return_id : null,
                'created_by' => (int) $anomaly->created_by,
                'created_by_name' => $anomaly->creator?->name,
                'processed_by' => $anomaly->processed_by !== null ? (int) $anomaly->processed_by : null,
                'processed_by_name' => $anomaly->processor?->name,
                'processed_at' => $anomaly->processed_at?->toIso8601String(),
                'processing_note' => $anomaly->processing_note,
                'created_at' => $anomaly->created_at?->toIso8601String(),
            ],
        );
    }

    /**
     * A-INV-07 库存异常详情
     * GET /api/v1/admin/inventory/anomalies/{id} (perm: inventory.view)
     */
    public function showAnomaly(Request $request, int $id): JsonResponse
    {
        $anomaly = SpecimenInventoryAnomaly::query()
            ->with(['specimen', 'creator', 'processor', 'borrowing', 'borrowingReturn'])
            ->whereKey($id)
            ->first();

        if (! $anomaly instanceof SpecimenInventoryAnomaly) {
            throw ApiException::fromCode(ErrorCode::NOT_FOUND, '异常记录不存在');
        }

        $inventoryLogs = SpecimenInventoryLog::query()
            ->where('anomaly_id', $id)
            ->orderBy('id')
            ->get()
            ->map(static fn (SpecimenInventoryLog $log): array => [
                'id' => (int) $log->id,
                'operation_no' => $log->operation_no,
                'balance_type' => $log->balance_type,
                'change_type' => $log->change_type,
                'quantity_delta' => (int) $log->quantity_delta,
                'before_quantity' => (int) $log->before_quantity,
                'after_quantity' => (int) $log->after_quantity,
                'created_at' => $log->created_at?->toIso8601String(),
            ])
            ->values()
            ->all();

        return ApiResponse::success([
            'id' => (int) $anomaly->id,
            'anomaly_no' => $anomaly->anomaly_no,
            'specimen_id' => (int) $anomaly->specimen_id,
            'borrowing_id' => $anomaly->borrowing_id !== null ? (int) $anomaly->borrowing_id : null,
            'borrowing_return_id' => $anomaly->borrowing_return_id !== null ? (int) $anomaly->borrowing_return_id : null,
            'source_type' => $anomaly->source_type,
            'anomaly_type' => $anomaly->anomaly_type,
            'status' => $anomaly->status,
            'quantity' => (int) $anomaly->quantity,
            'reason' => $anomaly->reason,
            'created_by' => (int) $anomaly->created_by,
            'created_by_name' => $anomaly->creator?->name,
            'processed_by' => $anomaly->processed_by !== null ? (int) $anomaly->processed_by : null,
            'processed_by_name' => $anomaly->processor?->name,
            'processed_at' => $anomaly->processed_at?->toIso8601String(),
            'processing_note' => $anomaly->processing_note,
            'created_at' => $anomaly->created_at?->toIso8601String(),
            'specimen' => $anomaly->specimen ? [
                'id' => (int) $anomaly->specimen->id,
                'specimen_code' => $anomaly->specimen->specimen_code,
                'name' => $anomaly->specimen->name,
            ] : null,
            'borrowing' => $anomaly->borrowing ? [
                'id' => (int) $anomaly->borrowing->id,
                'borrowing_no' => $anomaly->borrowing->borrowing_no,
                'specimen_id' => (int) $anomaly->borrowing->specimen_id,
                'status' => $anomaly->borrowing->status,
            ] : null,
            'borrowing_return' => $anomaly->borrowingReturn ? [
                'id' => (int) $anomaly->borrowingReturn->id,
                'borrowing_id' => (int) $anomaly->borrowingReturn->borrowing_id,
                'good_quantity' => (int) $anomaly->borrowingReturn->good_quantity,
                'damaged_quantity' => (int) $anomaly->borrowingReturn->damaged_quantity,
                'lost_quantity' => (int) $anomaly->borrowingReturn->lost_quantity,
                'returned_at' => $anomaly->borrowingReturn->returned_at?->toIso8601String(),
            ] : null,
            'inventory_logs' => $inventoryLogs,
        ]);
    }

    /**
     * A-INV-08 损坏异常修复完成
     * POST /api/v1/admin/inventory/anomalies/{id}/repair-complete (perm: inventory.anomaly_process)
     */
    public function repairAnomaly(Request $request, int $id): JsonResponse
    {
        $admin = $this->admin($request);

        $validated = Validator::make($request->all(), [
            'processing_note' => ['required', 'string', 'max:1000'],
        ], [
            'processing_note.required' => '处理说明不能为空',
        ])->validate();

        return $this->idempotencyService->execute(
            $request,
            'admin',
            (int) $admin->id,
            function () use ($admin, $id, $validated): JsonResponse {
                $result = $this->inventoryService->repairAnomaly(
                    $admin,
                    $id,
                    (string) $validated['processing_note'],
                );

                return ApiResponse::success($result);
            },
        );
    }

    /**
     * A-INV-09 损坏异常报废核销
     * POST /api/v1/admin/inventory/anomalies/{id}/scrap-writeoff (perm: inventory.anomaly_process)
     */
    public function scrapAnomaly(Request $request, int $id): JsonResponse
    {
        $admin = $this->admin($request);

        $validated = Validator::make($request->all(), [
            'processing_note' => ['required', 'string', 'max:1000'],
        ], [
            'processing_note.required' => '处理说明不能为空',
        ])->validate();

        return $this->idempotencyService->execute(
            $request,
            'admin',
            (int) $admin->id,
            function () use ($admin, $id, $validated): JsonResponse {
                $result = $this->inventoryService->scrapAnomaly(
                    $admin,
                    $id,
                    (string) $validated['processing_note'],
                );

                return ApiResponse::success($result);
            },
        );
    }

    private function admin(Request $request): AdminUser
    {
        $admin = $request->user('admin');
        if (! $admin instanceof AdminUser) {
            throw ApiException::fromCode(ErrorCode::UNAUTHENTICATED);
        }

        return $admin;
    }
}
