<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Notification extends Model
{
    public const UPDATED_AT = null;

    protected $table = 'notifications';

    protected $fillable = [
        'user_id',
        'notification_type',
        'title',
        'content',
        'business_type',
        'visit_reservation_id',
        'specimen_borrowing_id',
        'activity_registration_id',
        'dedup_key',
        'read_at',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'user_id' => 'integer',
            'visit_reservation_id' => 'integer',
            'specimen_borrowing_id' => 'integer',
            'activity_registration_id' => 'integer',
            'read_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function visitReservation(): BelongsTo
    {
        return $this->belongsTo(VisitReservation::class);
    }

    public function specimenBorrowing(): BelongsTo
    {
        return $this->belongsTo(SpecimenBorrowing::class);
    }

    public function activityRegistration(): BelongsTo
    {
        return $this->belongsTo(ActivityRegistration::class);
    }
}
