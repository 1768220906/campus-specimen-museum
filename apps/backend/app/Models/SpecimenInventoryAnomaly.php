<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SpecimenInventoryAnomaly extends Model
{
    protected $table = 'specimen_inventory_anomalies';

    protected $fillable = [
        'anomaly_no',
        'specimen_id',
        'borrowing_id',
        'borrowing_return_id',
        'source_type',
        'anomaly_type',
        'status',
        'quantity',
        'reason',
        'created_by',
        'processed_by',
        'processed_at',
        'processing_note',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'specimen_id' => 'integer',
            'borrowing_id' => 'integer',
            'borrowing_return_id' => 'integer',
            'quantity' => 'integer',
            'created_by' => 'integer',
            'processed_by' => 'integer',
            'processed_at' => 'datetime',
        ];
    }

    public function specimen(): BelongsTo
    {
        return $this->belongsTo(Specimen::class);
    }

    public function borrowing(): BelongsTo
    {
        return $this->belongsTo(SpecimenBorrowing::class, 'borrowing_id');
    }

    public function borrowingReturn(): BelongsTo
    {
        return $this->belongsTo(SpecimenBorrowingReturn::class, 'borrowing_return_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(AdminUser::class, 'created_by');
    }

    public function processor(): BelongsTo
    {
        return $this->belongsTo(AdminUser::class, 'processed_by');
    }
}
