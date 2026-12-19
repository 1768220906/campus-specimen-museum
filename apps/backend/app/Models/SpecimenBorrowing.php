<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SpecimenBorrowing extends Model
{
    protected $table = 'specimen_borrowings';

    protected $fillable = [
        'borrowing_no',
        'user_id',
        'specimen_id',
        'request_quantity',
        'purpose_type',
        'purpose_detail',
        'planned_borrow_date',
        'expected_return_date',
        'contact_name',
        'contact_phone',
        'status',
        'reviewed_by',
        'reviewed_at',
        'review_note',
        'cancelled_by_type',
        'cancelled_by_admin_id',
        'cancelled_at',
        'cancel_reason',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'user_id' => 'integer',
            'specimen_id' => 'integer',
            'request_quantity' => 'integer',
            'planned_borrow_date' => 'date',
            'expected_return_date' => 'date',
            'reviewed_by' => 'integer',
            'reviewed_at' => 'datetime',
            'cancelled_by_admin_id' => 'integer',
            'cancelled_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function specimen(): BelongsTo
    {
        return $this->belongsTo(Specimen::class);
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(AdminUser::class, 'reviewed_by');
    }

    public function cancelledByAdmin(): BelongsTo
    {
        return $this->belongsTo(AdminUser::class, 'cancelled_by_admin_id');
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(SpecimenBorrowingAttachment::class, 'borrowing_id');
    }

    public function lends(): HasMany
    {
        return $this->hasMany(SpecimenBorrowingLend::class, 'borrowing_id');
    }

    public function returns(): HasMany
    {
        return $this->hasMany(SpecimenBorrowingReturn::class, 'borrowing_id');
    }

    public function inventoryLogs(): HasMany
    {
        return $this->hasMany(SpecimenInventoryLog::class, 'borrowing_id');
    }

    public function notifications(): HasMany
    {
        return $this->hasMany(Notification::class, 'specimen_borrowing_id');
    }
}
