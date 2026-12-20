<?php

namespace App\Http\Controllers\User;

use App\Models\User;
use App\Services\ViewCountService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

class ScienceArticleController
{
    /**
     * U-ART-01 科普文章分类列表
     */
    public function categories(Request $request): JsonResponse
    {
        $counts = DB::table('science_articles')
            ->selectRaw('category_id, COUNT(*) AS aggregate')
            ->where('status', 'published')
            ->whereNull('deleted_at')
            ->groupBy('category_id');

        $rows = DB::table('science_article_categories as c')
            ->leftJoinSub($counts, 'a', function ($join) {
                $join->on('a.category_id', '=', 'c.id');
            })
            ->where('c.is_enabled', true)
            ->orderBy('c.sort_order')
            ->orderBy('c.id')
            ->select([
                'c.id',
                'c.name',
                'c.sort_order',
            ])
            ->selectRaw('COALESCE(a.aggregate, 0) AS article_count')
            ->get();

        $items = $rows->map(function ($row) {
            return [
                'id' => (int) $row->id,
                'name' => (string) $row->name,
                'sort_order' => (int) $row->sort_order,
                'article_count' => (int) $row->article_count,
            ];
        })->values()->all();

        return $this->success($request, ['items' => $items]);
    }

    /**
     * U-ART-02 科普文章列表与搜索
     */
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'category_id' => ['sometimes', 'nullable', 'integer', 'min:1'],
            'keyword' => ['sometimes', 'nullable', 'string', 'max:100'],
            'page' => ['sometimes', 'integer', 'min:1'],
            'page_size' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'sort_by' => ['sometimes', 'nullable', 'in:published_at,view_count'],
            'sort_order' => ['sometimes', 'nullable', 'in:asc,desc'],
        ]);

        $page = (int) ($validated['page'] ?? 1);
        $pageSize = (int) ($validated['page_size'] ?? 20);
        $sortBy = $validated['sort_by'] ?? 'published_at';
        $sortOrder = strtolower((string) ($validated['sort_order'] ?? 'desc'));

        $query = DB::table('science_articles as a')
            ->join('science_article_categories as c', 'c.id', '=', 'a.category_id')
            ->where('a.status', 'published')
            ->whereNull('a.deleted_at');

        if (! empty($validated['category_id'])) {
            $category = DB::table('science_article_categories')
                ->where('id', (int) $validated['category_id'])
                ->where('is_enabled', true)
                ->first();

            if ($category === null) {
                throw ValidationException::withMessages([
                    'category_id' => ['分类不存在'],
                ]);
            }

            $query->where('a.category_id', (int) $validated['category_id']);
        }

        $keyword = trim((string) ($validated['keyword'] ?? ''));
        if ($keyword !== '') {
            $escaped = addcslashes($keyword, '\\%_');
            $like = '%'.$escaped.'%';

            $query->where(function ($q) use ($like) {
                $q->where('a.title', 'ilike', $like)
                    ->orWhere('a.summary', 'ilike', $like)
                    ->orWhere('a.content', 'ilike', $like);
            });
        }

        $total = (int) (clone $query)->count();

        $rows = $query
            ->select([
                'a.id',
                'a.title',
                'a.summary',
                'a.author',
                'a.cover_image_path',
                'a.published_at',
                'a.view_count',
                'a.is_pinned',
                'a.category_id',
                'c.name AS category_name',
            ])
            ->orderByDesc('a.is_pinned')
            ->orderBy('a.'.$sortBy, $sortOrder)
            ->orderByDesc('a.id')
            ->offset(($page - 1) * $pageSize)
            ->limit($pageSize)
            ->get();

        $items = $rows->map(function ($row) {
            return [
                'id' => (int) $row->id,
                'title' => (string) $row->title,
                'summary' => $row->summary,
                'category' => [
                    'id' => (int) $row->category_id,
                    'name' => (string) $row->category_name,
                ],
                'author' => (string) $row->author,
                'cover_url' => $this->coverUrl($row->cover_image_path),
                'published_at' => $this->iso($row->published_at),
                'view_count' => (int) $row->view_count,
                'is_pinned' => (bool) $row->is_pinned,
            ];
        })->values()->all();

        return $this->success($request, [
            'items' => $items,
            'pagination' => $this->pagination($page, $pageSize, $total),
        ]);
    }

    /**
     * U-ART-03 科普文章详情与详情浏览量
     */
    public function show(Request $request, $id): JsonResponse
    {
        $article = DB::table('science_articles as a')
            ->join('science_article_categories as c', 'c.id', '=', 'a.category_id')
            ->where('a.id', (int) $id)
            ->where('a.status', 'published')
            ->whereNull('a.deleted_at')
            ->select([
                'a.id',
                'a.category_id',
                'a.title',
                'a.summary',
                'a.content',
                'a.author',
                'a.cover_image_path',
                'a.published_at',
                'a.view_count',
                'c.name AS category_name',
            ])
            ->first();

        if ($article === null) {
            return $this->error($request, 404, 40401, '文章不存在或未发布');
        }

        $user = $request->user('mini_user');
        $isAuthenticated = $user instanceof User;

        $viewResult = app(ViewCountService::class)->record(
            'science_article',
            (int) $article->id,
            $request
        );

        if ($isAuthenticated) {
            $this->upsertBrowseHistory((int) $user->id, (int) $article->id);
        }

        $isFavorite = false;
        if ($isAuthenticated) {
            $isFavorite = DB::table('science_article_favorites')
                ->where('user_id', (int) $user->id)
                ->where('science_article_id', (int) $article->id)
                ->exists();
        }

        $favoriteCount = (int) DB::table('science_article_favorites')
            ->where('science_article_id', (int) $article->id)
            ->count();

        $related = DB::table('science_articles')
            ->where('category_id', (int) $article->category_id)
            ->where('id', '<>', (int) $article->id)
            ->where('status', 'published')
            ->whereNull('deleted_at')
            ->orderByDesc('is_pinned')
            ->orderByDesc('published_at')
            ->limit(5)
            ->get(['id', 'title'])
            ->map(function ($row) {
                return [
                    'id' => (int) $row->id,
                    'title' => (string) $row->title,
                ];
            })
            ->values()
            ->all();

        $viewCount = (int) $article->view_count + (! empty($viewResult['counted']) ? 1 : 0);

        $response = $this->success($request, [
            'id' => (int) $article->id,
            'title' => (string) $article->title,
            'summary' => $article->summary,
            'content' => (string) $article->content,
            'category' => [
                'id' => (int) $article->category_id,
                'name' => (string) $article->category_name,
            ],
            'author' => (string) $article->author,
            'cover_url' => $this->coverUrl($article->cover_image_path),
            'published_at' => $this->iso($article->published_at),
            'view_count' => $viewCount,
            'favorite_count' => $favoriteCount,
            'is_favorite' => $isFavorite,
            'related_articles' => $related,
        ]);

        if (! $isAuthenticated && ! empty($viewResult['visitor_id'])) {
            $response->headers->set('X-Visitor-Id', (string) $viewResult['visitor_id']);
        }

        return $response;
    }

    /**
     * U-ART-04 收藏科普文章
     */
    public function favorite(Request $request, $id): JsonResponse
    {
        $user = $request->user('mini_user');
        if (! $user instanceof User) {
            return $this->error($request, 401, 40101, '登录状态无效');
        }

        $article = DB::table('science_articles')
            ->where('id', (int) $id)
            ->where('status', 'published')
            ->whereNull('deleted_at')
            ->first(['id']);

        if ($article === null) {
            return $this->error($request, 404, 40401, '文章不存在或未发布');
        }

        $articleId = (int) $article->id;
        $userId = (int) $user->id;
        $now = now();

        $existing = DB::table('science_article_favorites')
            ->where('user_id', $userId)
            ->where('science_article_id', $articleId)
            ->first();

        if ($existing === null) {
            $insert = [
                'user_id' => $userId,
                'science_article_id' => $articleId,
            ];

            if (Schema::hasColumn('science_article_favorites', 'created_at')) {
                $insert['created_at'] = $now;
            }
            if (Schema::hasColumn('science_article_favorites', 'updated_at')) {
                $insert['updated_at'] = $now;
            }

            DB::table('science_article_favorites')->insertOrIgnore($insert);

            $existing = DB::table('science_article_favorites')
                ->where('user_id', $userId)
                ->where('science_article_id', $articleId)
                ->first();
        }

        $favoritedAt = null;
        if ($existing !== null) {
            if (isset($existing->created_at)) {
                $favoritedAt = $existing->created_at;
            } elseif (isset($existing->favorited_at)) {
                $favoritedAt = $existing->favorited_at;
            }
        }

        return $this->success($request, [
            'science_article_id' => $articleId,
            'is_favorite' => true,
            'favorited_at' => $this->iso($favoritedAt ?? $now),
        ]);
    }

    /**
     * U-ART-05 取消收藏科普文章
     */
    public function unfavorite(Request $request, $id): JsonResponse
    {
        $user = $request->user('mini_user');
        if (! $user instanceof User) {
            return $this->error($request, 401, 40101, '登录状态无效');
        }

        $articleId = (int) $id;
        $userId = (int) $user->id;

        DB::table('science_article_favorites')
            ->where('user_id', $userId)
            ->where('science_article_id', $articleId)
            ->delete();

        return $this->success($request, [
            'science_article_id' => $articleId,
            'is_favorite' => false,
        ]);
    }

    private function upsertBrowseHistory(int $userId, int $articleId): void
    {
        $table = 'science_article_browse_histories';
        $keys = [
            'user_id' => $userId,
            'science_article_id' => $articleId,
        ];
        $now = now();

        $timeColumn = null;
        foreach (['viewed_at', 'last_viewed_at', 'browsed_at'] as $column) {
            if (Schema::hasColumn($table, $column)) {
                $timeColumn = $column;
                break;
            }
        }

        $existing = DB::table($table)->where($keys)->first();

        if ($existing !== null) {
            $updates = [];
            if ($timeColumn !== null) {
                $updates[$timeColumn] = $now;
            } elseif (Schema::hasColumn($table, 'updated_at')) {
                $updates['updated_at'] = $now;
            }

            if ($updates !== []) {
                DB::table($table)->where($keys)->update($updates);
            }

            return;
        }

        $insert = $keys;
        if (Schema::hasColumn($table, 'created_at')) {
            $insert['created_at'] = $now;
        }
        if (Schema::hasColumn($table, 'updated_at')) {
            $insert['updated_at'] = $now;
        }
        if ($timeColumn !== null) {
            $insert[$timeColumn] = $now;
        }

        DB::table($table)->insertOrIgnore($insert);
    }

    private function coverUrl(?string $path): ?string
    {
        if ($path === null || trim($path) === '') {
            return null;
        }

        if (preg_match('#^https?://#i', $path) === 1) {
            return $path;
        }

        return Storage::disk((string) config('museum.public_disk', 'public'))->url(ltrim($path, '/'));
    }

    private function iso($value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        return Carbon::parse($value)->toIso8601String();
    }

    /**
     * @return array{page: int, page_size: int, total: int, total_pages: int, has_more: bool}
     */
    private function pagination(int $page, int $pageSize, int $total): array
    {
        $totalPages = $pageSize > 0 ? (int) ceil($total / $pageSize) : 0;

        return [
            'page' => $page,
            'page_size' => $pageSize,
            'total' => $total,
            'total_pages' => $totalPages,
            'has_more' => ($page * $pageSize) < $total,
        ];
    }

    private function requestId(Request $request): ?string
    {
        $id = $request->attributes->get('request_id');
        if (! is_string($id) || $id === '') {
            $id = $request->header('X-Request-Id');
        }

        return is_string($id) && $id !== '' ? $id : null;
    }

    private function success(Request $request, mixed $data = null): JsonResponse
    {
        return response()->json([
            'code' => 200,
            'message' => '获取成功',
            'data' => $data,
            'request_id' => $this->requestId($request),
        ], 200, [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }

    private function error(Request $request, int $httpStatus, int $code, string $message): JsonResponse
    {
        return response()->json([
            'code' => $code,
            'message' => $message,
            'data' => null,
            'request_id' => $this->requestId($request),
        ], $httpStatus, [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
}
