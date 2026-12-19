<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SpecimenInventoryLog extends Model
{
    public const UPDATED_AT = null;

    protected $table = 'specimen_inventory_logs';

    protected $fillable = [
        'operation_no',
        'specimen_id',
        'balance_type',
        'change_type',
        'quantity_delta',
        'before_quantity',
        'after_quantity',
        'reason',
        'operator_id',
        'borrowing_id',
        'borrowing_lend_id',
        'borrowing_return_id',
        'anomaly_id',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'specimen_id' => 'integer',
            'quantity_delta' => 'integer',
            'before_quantity' => 'integer',
            'after_quantity' => 'integer',
            'operator_id' => 'integer',
            'borrowing_id' => 'integer',
            'borrowing_lend_id' => 'integer',
            'borrowing_return_id' => 'integer',
            'anomaly_id' => 'integer',
        ];
    }

    public function specimen(): BelongsTo
    {
        return $this->belongsTo(Specimen::class);
    }

    public function operator(): BelongsTo
    {
        return $this->belongsTo(AdminUser::class, 'operator_id');
    }

    public function borrowing(): BelongsTo
    {
        return $this->belongsTo(SpecimenBorrowing::class, 'borrowing_id');
    }

    public function borrowingLend(): BelongsTo
    {
        return $this->belongsTo(SpecimenBorrowingLend::class, 'borrowing_lend_id');
    }

    public function borrowingReturn(): BelongsTo
    {
        return $this->belongsTo(SpecimenBorrowingReturn::class, 'borrowing_return_id');
    }

    public function anomaly(): BelongsTo
    {
        return $this->belongsTo(SpecimenInventoryAnomaly::class, 'anomaly_id');
    }
}
