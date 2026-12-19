<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Activity extends Model
{
    use SoftDeletes;

    protected $table = 'activities';

    protected $fillable = [
        'title',
        'category',
        'cover_image_path',
        'intro',
        'notice',
        'start_at',
        'end_at',
        'location',
        'registration_start_at',
        'registration_end_at',
        'capacity',
        'requires_review',
        'speaker',
        'publish_status',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'start_at' => 'datetime',
            'end_at' => 'datetime',
            'registration_start_at' => 'datetime',
            'registration_end_at' => 'datetime',
            'capacity' => 'integer',
            'requires_review' => 'boolean',
        ];
    }

    public function registrations(): HasMany
    {
        return $this->hasMany(ActivityRegistration::class);
    }
}
