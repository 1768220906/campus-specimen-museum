<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class VisitTimeSlot extends Model
{
    protected $table = 'visit_time_slots';

    protected $fillable = [
        'name',
        'start_time',
        'end_time',
        'capacity',
        'description',
        'sort_order',
        'is_enabled',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'capacity' => 'integer',
            'sort_order' => 'integer',
            'is_enabled' => 'boolean',
        ];
    }

    public function reservations(): HasMany
    {
        return $this->hasMany(VisitReservation::class, 'time_slot_id');
    }
}
