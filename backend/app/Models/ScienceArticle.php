<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class ScienceArticle extends Model
{
    use SoftDeletes;

    protected $table = 'science_articles';

    protected $fillable = [
        'category_id',
        'title',
        'cover_image_path',
        'summary',
        'content',
        'author',
        'status',
        'is_pinned',
        'published_at',
        'view_count',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'category_id' => 'integer',
            'is_pinned' => 'boolean',
            'published_at' => 'datetime',
            'view_count' => 'integer',
        ];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(ScienceArticleCategory::class, 'category_id');
    }

    public function favorites(): HasMany
    {
        return $this->hasMany(ScienceArticleFavorite::class);
    }

    public function browseHistories(): HasMany
    {
        return $this->hasMany(ScienceArticleBrowseHistory::class);
    }
}
