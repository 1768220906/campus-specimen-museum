<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Specimen extends Model
{
    use SoftDeletes;

    protected $table = 'specimens';

    protected $fillable = [
        'category_id',
        'specimen_code',
        'name',
        'scientific_name',
        'aliases',
        'collection_location',
        'collection_date',
        'collector',
        'specimen_source',
        'morphology',
        'science_value',
        'popular_intro',
        'preservation_method',
        'storage_location',
        'total_quantity',
        'available_quantity',
        'borrowed_quantity',
        'abnormal_pending_quantity',
        'allow_borrow',
        'display_status',
        'view_count',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'category_id' => 'integer',
            'collection_date' => 'date',
            'total_quantity' => 'integer',
            'available_quantity' => 'integer',
            'borrowed_quantity' => 'integer',
            'abnormal_pending_quantity' => 'integer',
            'allow_borrow' => 'boolean',
            'view_count' => 'integer',
        ];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(SpecimenCategory::class, 'category_id');
    }

    public function images(): HasMany
    {
        return $this->hasMany(SpecimenImage::class);
    }

    public function favorites(): HasMany
    {
        return $this->hasMany(SpecimenFavorite::class);
    }

    public function browseHistories(): HasMany
    {
        return $this->hasMany(SpecimenBrowseHistory::class);
    }

    public function borrowings(): HasMany
    {
        return $this->hasMany(SpecimenBorrowing::class);
    }

    public function inventoryAnomalies(): HasMany
    {
        return $this->hasMany(SpecimenInventoryAnomaly::class);
    }

    public function inventoryLogs(): HasMany
    {
        return $this->hasMany(SpecimenInventoryLog::class);
    }
}
