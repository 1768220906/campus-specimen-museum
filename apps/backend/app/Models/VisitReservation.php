<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class VisitReservation extends Model
{
    protected $table = 'visit_reservations';

    protected $fillable = [
        'reservation_no',
        'user_id',
        'time_slot_id',
        'visit_date',
        'slot_name',
        'slot_start_time',
        'slot_end_time',
        'party_size',
        'contact_name',
        'contact_phone',
        'visit_note',
        'status',
        'reviewed_by',
        'reviewed_at',
        'review_note',
        'cancelled_by_type',
        'cancelled_by_admin_id',
        'cancelled_at',
        'cancel_reason',
        'arrival_result',
        'actual_attendee_count',
        'checked_in_at',
        'checked_in_by',
        'checkin_note',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'user_id' => 'integer',
            'time_slot_id' => 'integer',
            'visit_date' => 'date',
            'party_size' => 'integer',
            'reviewed_by' => 'integer',
            'reviewed_at' => 'datetime',
            'cancelled_by_admin_id' => 'integer',
            'cancelled_at' => 'datetime',
            'actual_attendee_count' => 'integer',
            'checked_in_at' => 'datetime',
            'checked_in_by' => 'integer',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function timeSlot(): BelongsTo
    {
        return $this->belongsTo(VisitTimeSlot::class, 'time_slot_id');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(AdminUser::class, 'reviewed_by');
    }

    public function cancelledByAdmin(): BelongsTo
    {
        return $this->belongsTo(AdminUser::class, 'cancelled_by_admin_id');
    }

    public function checkedInBy(): BelongsTo
    {
        return $this->belongsTo(AdminUser::class, 'checked_in_by');
    }

    public function notifications(): HasMany
    {
        return $this->hasMany(Notification::class, 'visit_reservation_id');
    }
}
