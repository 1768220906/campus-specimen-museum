<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SpecimenBrowseHistory extends Model
{
    protected $table = 'specimen_browse_histories';

    protected $fillable = [
        'user_id',
        'specimen_id',
        'last_viewed_at',
        'view_count',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'user_id' => 'integer',
            'specimen_id' => 'integer',
            'last_viewed_at' => 'datetime',
            'view_count' => 'integer',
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
}
