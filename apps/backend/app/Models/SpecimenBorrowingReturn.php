<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SpecimenBorrowingReturn extends Model
{
    public const CREATED_AT = null;

    public const UPDATED_AT = null;

    protected $table = 'specimen_borrowing_returns';

    protected $fillable = [
        'borrowing_id',
        'good_quantity',
        'damaged_quantity',
        'lost_quantity',
        'returned_at',
        'accepted_by',
        'anomaly_note',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'borrowing_id' => 'integer',
            'good_quantity' => 'integer',
            'damaged_quantity' => 'integer',
            'lost_quantity' => 'integer',
            'returned_at' => 'datetime',
            'accepted_by' => 'integer',
        ];
    }

    public function borrowing(): BelongsTo
    {
        return $this->belongsTo(SpecimenBorrowing::class, 'borrowing_id');
    }

    public function acceptor(): BelongsTo
    {
        return $this->belongsTo(AdminUser::class, 'accepted_by');
    }
}
