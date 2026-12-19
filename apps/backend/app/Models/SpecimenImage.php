<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SpecimenImage extends Model
{
    protected $table = 'specimen_images';

    protected $fillable = [
        'specimen_id',
        'image_path',
        'original_name',
        'mime_type',
        'file_size_bytes',
        'sort_order',
        'is_cover',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'specimen_id' => 'integer',
            'file_size_bytes' => 'integer',
            'sort_order' => 'integer',
            'is_cover' => 'boolean',
        ];
    }

    public function specimen(): BelongsTo
    {
        return $this->belongsTo(Specimen::class);
    }
}
