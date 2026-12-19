<?php

namespace App\Services;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Models\AdminUser;
use App\Models\Specimen;
use App\Models\SpecimenBorrowing;
use App\Models\SpecimenBorrowingLend;
use App\Models\SpecimenBorrowingReturn;
use App\Models\SpecimenInventoryAnomaly;
use App\Models\SpecimenInventoryLog;
use Illuminate\Support\Facades\DB;

/**
 * Single authoritative write point for specimen inventory counters and inventory logs.
 */
class InventoryService
{
    public function __construct(
        private readonly OperationLogService $operationLogService,
    ) {}

    /**
     * A-INV-03: Normal inbound registration.
     *
     * @return array<string, mixed>
     */
    public function inbound(AdminUser $admin, int $specimenId, int $quantity, ?string $note = null): array
    {
        if ($quantity <= 0) {
            throw $this->validationError('quantity', '入库数量必须大于0');
        }

        $reason = $this->reasonOr($note, '标本正常入库');

        return DB::transaction(function () use ($admin, $specimenId, $quantity, $reason): array {
            $specimen = $this->lockSpecimen($specimenId);

            $operationNo = $this->generateOperationNo('INBOUND');

            $beforeTotal = (int) $specimen->total_quantity;
            $beforeAvailable = (int) $specimen->available_quantity;

            $specimen->total_quantity = $beforeTotal + $quantity;
            $specimen->available_quantity = $beforeAvailable + $quantity;

            $this->assertInvariant($specimen);
            $specimen->save();

            $this->appendLog(
                $specimen,
                $operationNo,
                'total',
                'inbound',
                $quantity,
                $beforeTotal,
                $beforeTotal + $quantity,
                $reason,
                $admin,
            );
            $this->appendLog(
                $specimen,
                $operationNo,
                'available',
                'inbound',
                $quantity,
                $beforeAvailable,
                $beforeAvailable + $quantity,
                $reason,
                $admin,
            );

            $result = [
                'specimen_id' => (int) $specimen->id,
                'operation_no' => $operationNo,
                'quantity' => $quantity,
                'total_quantity' => (int) $specimen->total_quantity,
                'available_quantity' => (int) $specimen->available_quantity,
                'borrowed_quantity' => (int) $specimen->borrowed_quantity,
                'abnormal_pending_quantity' => (int) $specimen->abnormal_pending_quantity,
                'logs_written' => 2,
            ];

            $this->operationLogService->recordBusinessOperation(
                admin: $admin,
                module: 'inventory',
                action: 'inbound',
                summary: sprintf('标本 #%d 新增入库 %d 件', (int) $specimen->id, $quantity),
                targetType: 'specimen',
                targetId: (int) $specimen->id,
                detail: [
                    'operation_no' => $operationNo,
                    'quantity' => $quantity,
                    'total_quantity' => $result['total_quantity'],
                    'available_quantity' => $result['available_quantity'],
                    'borrowed_quantity' => $result['borrowed_quantity'],
                    'abnormal_pending_quantity' => $result['abnormal_pending_quantity'],
                    'reason' => $reason,
                ],
            );

            return $result;
        });
    }

    /**
     * A-INV-04: Inventory adjustment (increase / decrease / transfer_to_abnormal).
     *
     * @return array<string, mixed>
     */
    public function adjust(
        AdminUser $admin,
        int $specimenId,
        string $adjustType,
        int $quantity,
        string $reason,
        ?string $note = null,
    ): array {
        if ($quantity <= 0) {
            throw $this->validationError('quantity', '调整数量必须大于0');
        }

        $reason = trim($reason);
        if ($reason === '') {
            throw $this->validationError('reason', '调整原因不能为空');
        }

        if (! in_array($adjustType, ['increase', 'decrease', 'transfer_to_abnormal'], true)) {
            throw $this->validationError('adjustment_type', '调整类型无效');
        }

        if ($note !== null && trim($note) !== '' && $note !== $reason) {
            $reason = $reason.'：'.trim($note);
        }

        return DB::transaction(function () use ($admin, $specimenId, $adjustType, $quantity, $reason): array {
            $specimen = $this->lockSpecimen($specimenId);

            $anomalyNo = null;
            $anomalyId = null;
            $operationNo = null;

            if ($adjustType === 'increase') {
                $operationNo = $this->generateOperationNo('ADJ');
                $beforeTotal = (int) $specimen->total_quantity;
                $beforeAvailable = (int) $specimen->available_quantity;

                $specimen->total_quantity = $beforeTotal + $quantity;
                $specimen->available_quantity = $beforeAvailable + $quantity;
                $this->assertInvariant($specimen);
                $specimen->save();

                $this->appendLog($specimen, $operationNo, 'total', 'adjust_increase', $quantity, $beforeTotal, $beforeTotal + $quantity, $reason, $admin);
                $this->appendLog($specimen, $operationNo, 'available', 'adjust_increase', $quantity, $beforeAvailable, $beforeAvailable + $quantity, $reason, $admin);
            } elseif ($adjustType === 'decrease') {
                if ((int) $specimen->available_quantity < $quantity) {
                    throw ApiException::fromCode(ErrorCode::INSUFFICIENT_INVENTORY, '可借数量不足，无法完成调整');
                }

                $operationNo = $this->generateOperationNo('ADJ');
                $beforeTotal = (int) $specimen->total_quantity;
                $beforeAvailable = (int) $specimen->available_quantity;

                $specimen->total_quantity = $beforeTotal - $quantity;
                $specimen->available_quantity = $beforeAvailable - $quantity;
                $this->assertInvariant($specimen);
                $specimen->save();

                $this->appendLog($specimen, $operationNo, 'total', 'adjust_decrease', -$quantity, $beforeTotal, $beforeTotal - $quantity, $reason, $admin);
                $this->appendLog($specimen, $operationNo, 'available', 'adjust_decrease', -$quantity, $beforeAvailable, $beforeAvailable - $quantity, $reason, $admin);
            } else {
                if ((int) $specimen->available_quantity < $quantity) {
                    throw ApiException::fromCode(ErrorCode::INSUFFICIENT_INVENTORY, '可借数量不足，无法完成调整');
                }

                $operationNo = $this->generateOperationNo('ADJ');
                $anomalyNo = $this->generateAnomalyNo();

                $anomaly = SpecimenInventoryAnomaly::query()->create([
                    'anomaly_no' => $anomalyNo,
                    'specimen_id' => (int) $specimen->id,
                    'borrowing_id' => null,
                    'borrowing_return_id' => null,
                    'source_type' => 'inventory_adjustment',
                    'anomaly_type' => 'damaged',
                    'status' => 'pending_repair',
                    'quantity' => $quantity,
                    'reason' => $reason,
                    'created_by' => (int) $admin->id,
                    'processed_by' => null,
                    'processed_at' => null,
                    'processing_note' => null,
                ]);
                $anomalyId = (int) $anomaly->id;

                $beforeAvailable = (int) $specimen->available_quantity;
                $beforeAbnormal = (int) $specimen->abnormal_pending_quantity;

                $specimen->available_quantity = $beforeAvailable - $quantity;
                $specimen->abnormal_pending_quantity = $beforeAbnormal + $quantity;
                $this->assertInvariant($specimen);
                $specimen->save();

                $this->appendLog(
                    $specimen,
                    $operationNo,
                    'available',
                    'transfer_to_abnormal',
                    -$quantity,
                    $beforeAvailable,
                    $beforeAvailable - $quantity,
                    $reason,
                    $admin,
                    anomalyId: $anomalyId,
                );
                $this->appendLog(
                    $specimen,
                    $operationNo,
                    'abnormal_pending',
                    'transfer_to_abnormal',
                    $quantity,
                    $beforeAbnormal,
                    $beforeAbnormal + $quantity,
                    $reason,
                    $admin,
                    anomalyId: $anomalyId,
                );
            }

            $result = [
                'specimen_id' => (int) $specimen->id,
                'adjustment_type' => $adjustType,
                'quantity' => $quantity,
                'operation_no' => $operationNo,
                'anomaly_no' => $anomalyNo,
                'total_quantity' => (int) $specimen->total_quantity,
                'available_quantity' => (int) $specimen->available_quantity,
                'borrowed_quantity' => (int) $specimen->borrowed_quantity,
                'abnormal_pending_quantity' => (int) $specimen->abnormal_pending_quantity,
                'logs_written' => 2,
            ];

            $this->operationLogService->recordBusinessOperation(
                admin: $admin,
                module: 'inventory',
                action: 'adjust',
                summary: sprintf('标本 #%d 库存调整（%s %d 件）', (int) $specimen->id, $adjustType, $quantity),
                targetType: 'specimen',
                targetId: (int) $specimen->id,
                detail: [
                    'operation_no' => $operationNo,
                    'adjustment_type' => $adjustType,
                    'quantity' => $quantity,
                    'reason' => $reason,
                    'anomaly_no' => $anomalyNo,
                    'anomaly_id' => $anomalyId,
                    'total_quantity' => $result['total_quantity'],
                    'available_quantity' => $result['available_quantity'],
                    'borrowed_quantity' => $result['borrowed_quantity'],
                    'abnormal_pending_quantity' => $result['abnormal_pending_quantity'],
                ],
            );

            return $result;
        });
    }

    /**
     * A-INV-08: Complete repair for a damaged pending_repair anomaly.
     *
     * @return array<string, mixed>
     */
    public function repairAnomaly(AdminUser $admin, int $anomalyId, ?string $note = null): array
    {
        $note = $note !== null ? trim($note) : '';
        if ($note === '') {
            throw $this->validationError('processing_note', '处理说明不能为空');
        }

        return DB::transaction(function () use ($admin, $anomalyId, $note): array {
            $anomaly = SpecimenInventoryAnomaly::query()->whereKey($anomalyId)->lockForUpdate()->first();
            if (! $anomaly instanceof SpecimenInventoryAnomaly) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '异常记录不存在');
            }

            if ($anomaly->anomaly_type !== 'damaged' || $anomaly->status !== 'pending_repair') {
                throw ApiException::fromCode(ErrorCode::ANOMALY_STATE_FORBIDDEN, '当前异常状态不允许修复处理');
            }

            $quantity = (int) $anomaly->quantity;
            $specimen = $this->lockSpecimen((int) $anomaly->specimen_id);

            if ((int) $specimen->abnormal_pending_quantity < $quantity) {
                throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '异常待处理库存不足，无法完成修复');
            }

            $operationNo = $this->generateOperationNo('REPAIR');
            $reason = $this->reasonOr($anomaly->reason, '损坏异常修复完成');

            $beforeAbnormal = (int) $specimen->abnormal_pending_quantity;
            $beforeAvailable = (int) $specimen->available_quantity;

            $specimen->abnormal_pending_quantity = $beforeAbnormal - $quantity;
            $specimen->available_quantity = $beforeAvailable + $quantity;
            $this->assertInvariant($specimen);
            $specimen->save();

            $anomaly->status = 'repaired';
            $anomaly->processed_by = (int) $admin->id;
            $anomaly->processed_at = now();
            $anomaly->processing_note = $note;
            $anomaly->save();

            $this->appendLog(
                $specimen,
                $operationNo,
                'abnormal_pending',
                'repair_completed',
                -$quantity,
                $beforeAbnormal,
                $beforeAbnormal - $quantity,
                $reason,
                $admin,
                anomalyId: (int) $anomaly->id,
            );
            $this->appendLog(
                $specimen,
                $operationNo,
                'available',
                'repair_completed',
                $quantity,
                $beforeAvailable,
                $beforeAvailable + $quantity,
                $reason,
                $admin,
                anomalyId: (int) $anomaly->id,
            );

            $result = [
                'anomaly_id' => (int) $anomaly->id,
                'status' => 'repaired',
                'quantity' => $quantity,
                'operation_no' => $operationNo,
                'total_quantity' => (int) $specimen->total_quantity,
                'available_quantity' => (int) $specimen->available_quantity,
                'borrowed_quantity' => (int) $specimen->borrowed_quantity,
                'abnormal_pending_quantity' => (int) $specimen->abnormal_pending_quantity,
                'logs_written' => 2,
            ];

            $this->operationLogService->recordBusinessOperation(
                admin: $admin,
                module: 'inventory',
                action: 'repair_completed',
                summary: sprintf('异常 #%d 修复完成，恢复可借库存 %d 件', (int) $anomaly->id, $quantity),
                targetType: 'specimen_inventory_anomaly',
                targetId: (int) $anomaly->id,
                detail: [
                    'operation_no' => $operationNo,
                    'anomaly_no' => $anomaly->anomaly_no,
                    'specimen_id' => (int) $specimen->id,
                    'quantity' => $quantity,
                    'processing_note' => $note,
                    'total_quantity' => $result['total_quantity'],
                    'available_quantity' => $result['available_quantity'],
                    'borrowed_quantity' => $result['borrowed_quantity'],
                    'abnormal_pending_quantity' => $result['abnormal_pending_quantity'],
                ],
            );

            return $result;
        });
    }

    /**
     * A-INV-09: Scrap write-off for a damaged pending_repair anomaly.
     *
     * @return array<string, mixed>
     */
    public function scrapAnomaly(AdminUser $admin, int $anomalyId, ?string $note = null): array
    {
        $note = $note !== null ? trim($note) : '';
        if ($note === '') {
            throw $this->validationError('processing_note', '处理说明不能为空');
        }

        return DB::transaction(function () use ($admin, $anomalyId, $note): array {
            $anomaly = SpecimenInventoryAnomaly::query()->whereKey($anomalyId)->lockForUpdate()->first();
            if (! $anomaly instanceof SpecimenInventoryAnomaly) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '异常记录不存在');
            }

            if ($anomaly->anomaly_type !== 'damaged' || $anomaly->status !== 'pending_repair') {
                throw ApiException::fromCode(ErrorCode::ANOMALY_STATE_FORBIDDEN, '当前异常状态不允许报废处理');
            }

            $quantity = (int) $anomaly->quantity;
            $specimen = $this->lockSpecimen((int) $anomaly->specimen_id);

            if ((int) $specimen->abnormal_pending_quantity < $quantity || (int) $specimen->total_quantity < $quantity) {
                throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '异常待处理库存不足，无法完成报废核销');
            }

            $operationNo = $this->generateOperationNo('SCRAP');
            $reason = $this->reasonOr($anomaly->reason, '损坏异常报废核销');

            $beforeAbnormal = (int) $specimen->abnormal_pending_quantity;
            $beforeTotal = (int) $specimen->total_quantity;

            $specimen->abnormal_pending_quantity = $beforeAbnormal - $quantity;
            $specimen->total_quantity = $beforeTotal - $quantity;
            $this->assertInvariant($specimen);
            $specimen->save();

            $anomaly->status = 'scrapped';
            $anomaly->processed_by = (int) $admin->id;
            $anomaly->processed_at = now();
            $anomaly->processing_note = $note;
            $anomaly->save();

            $this->appendLog(
                $specimen,
                $operationNo,
                'abnormal_pending',
                'scrap_writeoff',
                -$quantity,
                $beforeAbnormal,
                $beforeAbnormal - $quantity,
                $reason,
                $admin,
                anomalyId: (int) $anomaly->id,
            );
            $this->appendLog(
                $specimen,
                $operationNo,
                'total',
                'scrap_writeoff',
                -$quantity,
                $beforeTotal,
                $beforeTotal - $quantity,
                $reason,
                $admin,
                anomalyId: (int) $anomaly->id,
            );

            $result = [
                'anomaly_id' => (int) $anomaly->id,
                'status' => 'scrapped',
                'quantity' => $quantity,
                'operation_no' => $operationNo,
                'total_quantity' => (int) $specimen->total_quantity,
                'available_quantity' => (int) $specimen->available_quantity,
                'borrowed_quantity' => (int) $specimen->borrowed_quantity,
                'abnormal_pending_quantity' => (int) $specimen->abnormal_pending_quantity,
                'logs_written' => 2,
            ];

            $this->operationLogService->recordBusinessOperation(
                admin: $admin,
                module: 'inventory',
                action: 'scrap_writeoff',
                summary: sprintf('异常 #%d 报废核销 %d 件', (int) $anomaly->id, $quantity),
                targetType: 'specimen_inventory_anomaly',
                targetId: (int) $anomaly->id,
                detail: [
                    'operation_no' => $operationNo,
                    'anomaly_no' => $anomaly->anomaly_no,
                    'specimen_id' => (int) $specimen->id,
                    'quantity' => $quantity,
                    'processing_note' => $note,
                    'total_quantity' => $result['total_quantity'],
                    'available_quantity' => $result['available_quantity'],
                    'borrowed_quantity' => $result['borrowed_quantity'],
                    'abnormal_pending_quantity' => $result['abnormal_pending_quantity'],
                ],
            );

            return $result;
        });
    }

    /**
     * Shared transactional lend-out mutation called by BorrowingService.
     * Caller must hold an active transaction and have locked borrowing then specimen.
     */
    public function recordLendOut(
        Specimen $lockedSpecimen,
        SpecimenBorrowing $borrowing,
        SpecimenBorrowingLend $lend,
        AdminUser $admin,
        int $quantity,
        ?string $note = null,
    ): string {
        if ($quantity <= 0) {
            throw ApiException::fromCode(ErrorCode::INVALID_LEND_QUANTITY, '实际借出数量必须大于0');
        }

        if ((int) $lockedSpecimen->available_quantity < $quantity) {
            throw ApiException::fromCode(ErrorCode::INSUFFICIENT_INVENTORY, '库存不足或超过可借数量');
        }

        $operationNo = $this->generateOperationNo('BRW');
        $reason = $this->reasonOr($note, '标本实际借出');

        $beforeAvailable = (int) $lockedSpecimen->available_quantity;
        $beforeBorrowed = (int) $lockedSpecimen->borrowed_quantity;

        $lockedSpecimen->available_quantity = $beforeAvailable - $quantity;
        $lockedSpecimen->borrowed_quantity = $beforeBorrowed + $quantity;
        $this->assertInvariant($lockedSpecimen);
        $lockedSpecimen->save();

        $this->appendLog(
            $lockedSpecimen,
            $operationNo,
            'available',
            'borrow_out',
            -$quantity,
            $beforeAvailable,
            $beforeAvailable - $quantity,
            $reason,
            $admin,
            borrowingId: (int) $borrowing->id,
            borrowingLendId: (int) $lend->id,
        );
        $this->appendLog(
            $lockedSpecimen,
            $operationNo,
            'borrowed',
            'borrow_out',
            $quantity,
            $beforeBorrowed,
            $beforeBorrowed + $quantity,
            $reason,
            $admin,
            borrowingId: (int) $borrowing->id,
            borrowingLendId: (int) $lend->id,
        );

        return $operationNo;
    }

    /**
     * Shared transactional return mutation called by BorrowingService.
     * Caller must hold an active transaction and have locked borrowing then specimen.
     *
     * @return list<string>
     */
    public function recordReturn(
        Specimen $lockedSpecimen,
        SpecimenBorrowing $borrowing,
        SpecimenBorrowingReturn $returnRecord,
        AdminUser $admin,
        int $normalQty,
        int $damagedQty,
        int $lostQty,
        ?SpecimenInventoryAnomaly $damagedAnomaly = null,
        ?SpecimenInventoryAnomaly $lostAnomaly = null,
        ?string $note = null,
    ): array {
        if ($normalQty < 0 || $damagedQty < 0 || $lostQty < 0) {
            throw ApiException::fromCode(ErrorCode::INVALID_RETURN_OR_ANOMALY, '归还数量不能为负数');
        }

        $totalReturn = $normalQty + $damagedQty + $lostQty;
        if ($totalReturn <= 0) {
            return [];
        }

        if ((int) $lockedSpecimen->borrowed_quantity < $totalReturn) {
            throw ApiException::fromCode(ErrorCode::EXCEED_REMAINING_RETURN, '归还数量超过剩余未还数量');
        }

        if ($damagedQty > 0 && ! $damagedAnomaly instanceof SpecimenInventoryAnomaly) {
            throw ApiException::fromCode(ErrorCode::INVALID_RETURN_OR_ANOMALY, '损坏归还缺少异常记录');
        }

        if ($lostQty > 0 && ! $lostAnomaly instanceof SpecimenInventoryAnomaly) {
            throw ApiException::fromCode(ErrorCode::INVALID_RETURN_OR_ANOMALY, '丢失归还缺少异常记录');
        }

        $operationNos = [];
        $fallbackReason = $this->reasonOr($note, '标本归还入库');

        if ($normalQty > 0) {
            $operationNo = $this->generateOperationNo('RET');
            $operationNos[] = $operationNo;

            $beforeBorrowed = (int) $lockedSpecimen->borrowed_quantity;
            $beforeAvailable = (int) $lockedSpecimen->available_quantity;

            $lockedSpecimen->borrowed_quantity = $beforeBorrowed - $normalQty;
            $lockedSpecimen->available_quantity = $beforeAvailable + $normalQty;
            $this->assertInvariant($lockedSpecimen);

            $this->appendLog(
                $lockedSpecimen,
                $operationNo,
                'borrowed',
                'return_good',
                -$normalQty,
                $beforeBorrowed,
                $beforeBorrowed - $normalQty,
                $fallbackReason,
                $admin,
                borrowingId: (int) $borrowing->id,
                borrowingReturnId: (int) $returnRecord->id,
            );
            $this->appendLog(
                $lockedSpecimen,
                $operationNo,
                'available',
                'return_good',
                $normalQty,
                $beforeAvailable,
                $beforeAvailable + $normalQty,
                $fallbackReason,
                $admin,
                borrowingId: (int) $borrowing->id,
                borrowingReturnId: (int) $returnRecord->id,
            );
        }

        if ($damagedQty > 0) {
            $operationNo = $this->generateOperationNo('RETD');
            $operationNos[] = $operationNo;

            $beforeBorrowed = (int) $lockedSpecimen->borrowed_quantity;
            $beforeAbnormal = (int) $lockedSpecimen->abnormal_pending_quantity;

            $lockedSpecimen->borrowed_quantity = $beforeBorrowed - $damagedQty;
            $lockedSpecimen->abnormal_pending_quantity = $beforeAbnormal + $damagedQty;
            $this->assertInvariant($lockedSpecimen);

            $this->appendLog(
                $lockedSpecimen,
                $operationNo,
                'borrowed',
                'return_damaged',
                -$damagedQty,
                $beforeBorrowed,
                $beforeBorrowed - $damagedQty,
                $fallbackReason,
                $admin,
                borrowingId: (int) $borrowing->id,
                borrowingReturnId: (int) $returnRecord->id,
                anomalyId: (int) $damagedAnomaly->id,
            );
            $this->appendLog(
                $lockedSpecimen,
                $operationNo,
                'abnormal_pending',
                'return_damaged',
                $damagedQty,
                $beforeAbnormal,
                $beforeAbnormal + $damagedQty,
                $fallbackReason,
                $admin,
                borrowingId: (int) $borrowing->id,
                borrowingReturnId: (int) $returnRecord->id,
                anomalyId: (int) $damagedAnomaly->id,
            );
        }

        if ($lostQty > 0) {
            $operationNo = $this->generateOperationNo('RETL');
            $operationNos[] = $operationNo;

            $beforeBorrowed = (int) $lockedSpecimen->borrowed_quantity;
            $beforeTotal = (int) $lockedSpecimen->total_quantity;

            $lockedSpecimen->borrowed_quantity = $beforeBorrowed - $lostQty;
            $lockedSpecimen->total_quantity = $beforeTotal - $lostQty;
            $this->assertInvariant($lockedSpecimen);

            $this->appendLog(
                $lockedSpecimen,
                $operationNo,
                'borrowed',
                'return_lost',
                -$lostQty,
                $beforeBorrowed,
                $beforeBorrowed - $lostQty,
                $fallbackReason,
                $admin,
                borrowingId: (int) $borrowing->id,
                borrowingReturnId: (int) $returnRecord->id,
                anomalyId: (int) $lostAnomaly->id,
            );
            $this->appendLog(
                $lockedSpecimen,
                $operationNo,
                'total',
                'return_lost',
                -$lostQty,
                $beforeTotal,
                $beforeTotal - $lostQty,
                $fallbackReason,
                $admin,
                borrowingId: (int) $borrowing->id,
                borrowingReturnId: (int) $returnRecord->id,
                anomalyId: (int) $lostAnomaly->id,
            );
        }

        $this->assertInvariant($lockedSpecimen);
        $lockedSpecimen->save();

        return array_values($operationNos);
    }

    private function lockSpecimen(int $specimenId): Specimen
    {
        $specimen = Specimen::query()
            ->whereKey($specimenId)
            ->lockForUpdate()
            ->first();

        if (! $specimen instanceof Specimen) {
            throw ApiException::fromCode(ErrorCode::NOT_FOUND, '标本不存在');
        }

        $this->assertInvariant($specimen);

        return $specimen;
    }

    private function assertInvariant(Specimen $specimen): void
    {
        $total = (int) $specimen->total_quantity;
        $available = (int) $specimen->available_quantity;
        $borrowed = (int) $specimen->borrowed_quantity;
        $abnormal = (int) $specimen->abnormal_pending_quantity;

        if ($total < 0 || $available < 0 || $borrowed < 0 || $abnormal < 0) {
            throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '库存数量不能为负数');
        }

        if ($total !== $available + $borrowed + $abnormal) {
            throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '库存四项恒等式校验失败');
        }
    }

    private function appendLog(
        Specimen $specimen,
        string $operationNo,
        string $balanceType,
        string $changeType,
        int $delta,
        int $before,
        int $after,
        string $reason,
        AdminUser $admin,
        ?int $borrowingId = null,
        ?int $borrowingLendId = null,
        ?int $borrowingReturnId = null,
        ?int $anomalyId = null,
    ): void {
        if ($delta === 0) {
            throw ApiException::fromCode(ErrorCode::INTERNAL_ERROR, '库存流水变动量不能为0');
        }

        if ($before < 0 || $after < 0 || $after !== $before + $delta) {
            throw ApiException::fromCode(ErrorCode::INTERNAL_ERROR, '库存流水前后数量不一致');
        }

        SpecimenInventoryLog::query()->create([
            'operation_no' => $operationNo,
            'specimen_id' => (int) $specimen->id,
            'balance_type' => $balanceType,
            'change_type' => $changeType,
            'quantity_delta' => $delta,
            'before_quantity' => $before,
            'after_quantity' => $after,
            'reason' => $this->reasonOr($reason, '库存变动'),
            'operator_id' => (int) $admin->id,
            'borrowing_id' => $borrowingId,
            'borrowing_lend_id' => $borrowingLendId,
            'borrowing_return_id' => $borrowingReturnId,
            'anomaly_id' => $anomalyId,
        ]);
    }

    private function generateOperationNo(string $prefix): string
    {
        $date = now()->format('Ymd');

        for ($i = 0; $i < 10; $i++) {
            $candidate = sprintf('OP-%s-%s-%04d', $prefix, $date, random_int(0, 9999));
            $exists = SpecimenInventoryLog::query()
                ->where('operation_no', $candidate)
                ->exists();

            if (! $exists) {
                return $candidate;
            }
        }

        return sprintf('OP-%s-%s-%s', $prefix, $date, strtoupper(bin2hex(random_bytes(5))));
    }

    private function generateAnomalyNo(): string
    {
        $date = now()->format('Ymd');

        for ($i = 0; $i < 10; $i++) {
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

    private function reasonOr(?string $value, string $default): string
    {
        $trimmed = $value !== null ? trim($value) : '';

        return $trimmed !== '' ? $trimmed : $default;
    }

    private function validationError(string $field, string $message): ApiException
    {
        return ApiException::fromCode(ErrorCode::VALIDATION_FAILED, ErrorCode::VALIDATION_FAILED->defaultMessage(), [
            'errors' => [$field => [$message]],
        ]);
    }
}
