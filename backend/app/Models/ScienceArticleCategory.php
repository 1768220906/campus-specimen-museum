<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ScienceArticleCategory extends Model
{
    protected $table = 'science_article_categories';

    protected $fillable = [
        'name',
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

    public function articles(): HasMany
    {
        return $this->hasMany(ScienceArticle::class, 'category_id');
    }
}
