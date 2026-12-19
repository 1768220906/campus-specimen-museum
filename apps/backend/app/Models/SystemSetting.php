<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SystemSetting extends Model
{
    protected $table = 'system_settings';

    public $incrementing = false;

    protected $keyType = 'int';

    protected $fillable = [
        'museum_name',
        'museum_intro',
        'opening_hours',
        'closed_day_note',
        'address',
        'contact_phone',
        'advance_booking_days',
        'max_reservation_people',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'advance_booking_days' => 'integer',
            'max_reservation_people' => 'integer',
        ];
    }
}
