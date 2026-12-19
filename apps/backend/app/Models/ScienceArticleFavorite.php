<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ScienceArticleFavorite extends Model
{
    public const UPDATED_AT = null;

    protected $table = 'science_article_favorites';

    protected $fillable = [
        'user_id',
        'science_article_id',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'user_id' => 'integer',
            'science_article_id' => 'integer',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function scienceArticle(): BelongsTo
    {
        return $this->belongsTo(ScienceArticle::class);
    }
}
