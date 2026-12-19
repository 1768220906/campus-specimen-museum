<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ScienceArticleBrowseHistory extends Model
{
    protected $table = 'science_article_browse_histories';

    protected $fillable = [
        'user_id',
        'science_article_id',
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
            'science_article_id' => 'integer',
            'last_viewed_at' => 'datetime',
            'view_count' => 'integer',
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
