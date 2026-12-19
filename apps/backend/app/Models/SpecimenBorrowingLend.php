<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SpecimenBorrowingLend extends Model
{
    public const CREATED_AT = null;

    public const UPDATED_AT = null;

    protected $table = 'specimen_borrowing_lends';

    protected $fillable = [
        'borrowing_id',
        'actual_quantity',
        'lent_at',
        'handled_by',
        'remark',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'borrowing_id' => 'integer',
            'actual_quantity' => 'integer',
            'lent_at' => 'datetime',
            'handled_by' => 'integer',
        ];
    }

    public function borrowing(): BelongsTo
    {
        return $this->belongsTo(SpecimenBorrowing::class, 'borrowing_id');
    }

    public function handler(): BelongsTo
    {
        return $this->belongsTo(AdminUser::class, 'handled_by');
    }
}
