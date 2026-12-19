<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ActivityRegistration extends Model
{
    protected $table = 'activity_registrations';

    protected $fillable = [
        'activity_id',
        'user_id',
        'status',
        'registered_at',
        'reviewed_by',
        'reviewed_at',
        'review_note',
        'cancelled_by_type',
        'cancelled_by_admin_id',
        'cancelled_at',
        'cancel_reason',
        'attendance_recorded_by',
        'attendance_recorded_at',
        'attendance_note',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'activity_id' => 'integer',
            'user_id' => 'integer',
            'registered_at' => 'datetime',
            'reviewed_by' => 'integer',
            'reviewed_at' => 'datetime',
            'cancelled_by_admin_id' => 'integer',
            'cancelled_at' => 'datetime',
            'attendance_recorded_by' => 'integer',
            'attendance_recorded_at' => 'datetime',
        ];
    }

    public function activity(): BelongsTo
    {
        return $this->belongsTo(Activity::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(AdminUser::class, 'reviewed_by');
    }

    public function cancelledByAdmin(): BelongsTo
    {
        return $this->belongsTo(AdminUser::class, 'cancelled_by_admin_id');
    }

    public function attendanceRecorder(): BelongsTo
    {
        return $this->belongsTo(AdminUser::class, 'attendance_recorded_by');
    }

    public function notifications(): HasMany
    {
        return $this->hasMany(Notification::class, 'activity_registration_id');
    }
}
