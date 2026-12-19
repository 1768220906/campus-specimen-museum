<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SpecimenCategory extends Model
{
    protected $table = 'specimen_categories';

    protected $fillable = [
        'name',
        'code',
        'image_path',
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
            'sort_order' => 'integer',
            'is_enabled' => 'boolean',
        ];
    }

    public function specimens(): HasMany
    {
        return $this->hasMany(Specimen::class, 'category_id');
    }
}
