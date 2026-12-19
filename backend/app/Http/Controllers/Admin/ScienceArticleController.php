<?php

namespace App\Http\Controllers\Admin;

use App\Models\AdminUser;
use App\Services\OperationLogService;
use App\Support\HtmlSanitizer;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Throwable;

class ScienceArticleController
{
    /**
     * A-ART-01 文章分类列表
     */
    public function categories(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'keyword' => ['sometimes', 'nullable', 'string', 'max:100'],
            'is_enabled' => ['sometimes', 'nullable', 'boolean'],
            'page' => ['sometimes', 'integer', 'min:1'],
            'page_size' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        $page = (int) ($validated['page'] ?? 1);
        $pageSize = (int) ($validated['page_size'] ?? 20);

        $counts = DB::table('science_articles')
            ->selectRaw('category_id, COUNT(*) AS aggregate')
            ->whereNull('deleted_at')
            ->groupBy('category_id');

        $query = DB::table('science_article_categories as c')
            ->leftJoinSub($counts, 'a', function ($join) {
                $join->on('a.category_id', '=', 'c.id');
            });

        $keyword = trim((string) ($validated['keyword'] ?? ''));
        if ($keyword !== '') {
            $escaped = addcslashes($keyword, '\\%_');
            $query->where('c.name', 'ilike', '%'.$escaped.'%');
        }

        if (array_key_exists('is_enabled', $validated) && $validated['is_enabled'] !== null) {
            $query->where('c.is_enabled', filter_var($validated['is_enabled'], FILTER_VALIDATE_BOOLEAN));
        }

        $total = (int) (clone $query)->count();

        $rows = $query
            ->select([
                'c.id',
                'c.name',
                'c.sort_order',
                'c.is_enabled',
            ])
            ->selectRaw('COALESCE(a.aggregate, 0) AS article_count')
            ->orderBy('c.sort_order')
            ->orderBy('c.id')
            ->offset(($page - 1) * $pageSize)
            ->limit($pageSize)
            ->get();

        $items = $rows->map(function ($row) {
            return [
                'id' => (int) $row->id,
                'name' => (string) $row->name,
                'sort_order' => (int) $row->sort_order,
                'is_enabled' => (bool) $row->is_enabled,
                'article_count' => (int) $row->article_count,
            ];
        })->values()->all();

        return $this->success($request, [
            'items' => $items,
            'pagination' => $this->pagination($page, $pageSize, $total),
        ]);
    }

    /**
     * A-ART-02 新增文章分类
     */
    public function storeCategory(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'sort_order' => ['sometimes', 'nullable', 'integer', 'min:0'],
            'is_enabled' => ['sometimes', 'nullable', 'boolean'],
        ]);

        $name = $this->cleanRequiredName($validated['name'], 'name');

        if ($this->categoryNameExists($name)) {
            return $this->error($request, 409, 40901, '文章分类名称已存在');
        }

        $sortOrder = (int) ($validated['sort_order'] ?? 0);
        $isEnabled = array_key_exists('is_enabled', $validated) && $validated['is_enabled'] !== null
            ? filter_var($validated['is_enabled'], FILTER_VALIDATE_BOOLEAN)
            : true;
        $now = now();

        $id = DB::transaction(function () use ($request, $name, $sortOrder, $isEnabled, $now) {
            $id = (int) DB::table('science_article_categories')->insertGetId([
                'name' => $name,
                'sort_order' => $sortOrder,
                'is_enabled' => $isEnabled,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            $this->logOperation(
                $request,
                'article_category',
                'create',
                '新增文章分类：'.$name,
                'science_article_category',
                $id,
                [
                    'name' => $name,
                    'sort_order' => $sortOrder,
                    'is_enabled' => $isEnabled,
                ]
            );

            return $id;
        });

        return $this->success($request, [
            'id' => $id,
            'name' => $name,
            'sort_order' => $sortOrder,
            'is_enabled' => $isEnabled,
        ]);
    }

    /**
     * A-ART-03 修改文章分类及启停
     */
    public function updateCategory(Request $request, $id): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:100'],
            'sort_order' => ['sometimes', 'required', 'integer', 'min:0'],
            'is_enabled' => ['sometimes', 'required', 'boolean'],
        ]);

        if ($validated === []) {
            throw ValidationException::withMessages([
                'name' => ['至少提交一项可修改字段'],
            ]);
        }

        $categoryId = (int) $id;
        $category = DB::table('science_article_categories')->where('id', $categoryId)->first();

        if ($category === null) {
            return $this->error($request, 404, 40401, '文章分类不存在');
        }

        $updates = [];

        if (array_key_exists('name', $validated)) {
            $name = $this->cleanRequiredName($validated['name'], 'name');

            if ($this->categoryNameExists($name, $categoryId)) {
                return $this->error($request, 409, 40901, '文章分类名称已存在');
            }

            $updates['name'] = $name;
        }

        if (array_key_exists('sort_order', $validated)) {
            $updates['sort_order'] = (int) $validated['sort_order'];
        }

        if (array_key_exists('is_enabled', $validated)) {
            $updates['is_enabled'] = filter_var($validated['is_enabled'], FILTER_VALIDATE_BOOLEAN);
        }

        $updates['updated_at'] = now();

        DB::transaction(function () use ($request, $categoryId, $updates) {
            DB::table('science_article_categories')->where('id', $categoryId)->update($updates);

            $this->logOperation(
                $request,
                'article_category',
                'update',
                '修改文章分类：'.$categoryId,
                'science_article_category',
                $categoryId,
                $updates
            );
        });

        $fresh = DB::table('science_article_categories')->where('id', $categoryId)->first();

        return $this->success($request, [
            'id' => (int) $fresh->id,
            'name' => (string) $fresh->name,
            'sort_order' => (int) $fresh->sort_order,
            'is_enabled' => (bool) $fresh->is_enabled,
        ]);
    }

    /**
     * A-ART-04 删除文章分类
     */
    public function destroyCategory(Request $request, $id): JsonResponse
    {
        $categoryId = (int) $id;
        $category = DB::table('science_article_categories')->where('id', $categoryId)->first();

        if ($category === null) {
            return $this->error($request, 404, 40401, '文章分类不存在');
        }

        $deleted = DB::transaction(function () use ($request, $categoryId, $category) {
            $referenced = DB::table('science_articles')
                ->where('category_id', $categoryId)
                ->exists();

            if ($referenced) {
                return false;
            }

            DB::table('science_article_categories')->where('id', $categoryId)->delete();

            $this->logOperation(
                $request,
                'article_category',
                'delete',
                '删除文章分类：'.$category->name,
                'science_article_category',
                $categoryId,
                ['name' => $category->name]
            );

            return true;
        });

        if (! $deleted) {
            return $this->error($request, 409, 40901, '分类下存在文章，不能删除');
        }

        return $this->success($request, [
            'id' => $categoryId,
            'deleted' => true,
        ]);
    }

    /**
     * A-ART-05 文章列表
     */
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'keyword' => ['sometimes', 'nullable', 'string', 'max:100'],
            'category_id' => ['sometimes', 'nullable', 'integer', 'min:1'],
            'status' => ['sometimes', 'nullable', 'in:draft,published,offline'],
            'is_pinned' => ['sometimes', 'nullable', 'in:0,1'],
            'page' => ['sometimes', 'integer', 'min:1'],
            'page_size' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        $page = (int) ($validated['page'] ?? 1);
        $pageSize = (int) ($validated['page_size'] ?? 20);

        $query = DB::table('science_articles as a')
            ->leftJoin('science_article_categories as c', 'c.id', '=', 'a.category_id')
            ->whereNull('a.deleted_at');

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

        if (! empty($validated['category_id'])) {
            $query->where('a.category_id', (int) $validated['category_id']);
        }

        if (! empty($validated['status'])) {
            $query->where('a.status', $validated['status']);
        }

        if (array_key_exists('is_pinned', $validated) && $validated['is_pinned'] !== null) {
            $query->where('a.is_pinned', filter_var($validated['is_pinned'], FILTER_VALIDATE_BOOLEAN));
        }

        $total = (int) (clone $query)->count();

        $rows = $query
            ->select([
                'a.id',
                'a.title',
                'a.author',
                'a.status',
                'a.is_pinned',
                'a.view_count',
                'a.published_at',
                'c.name AS category_name',
            ])
            ->orderByDesc('a.is_pinned')
            ->orderByRaw('a.published_at DESC NULLS LAST')
            ->orderByDesc('a.id')
            ->offset(($page - 1) * $pageSize)
            ->limit($pageSize)
            ->get();

        $items = $rows->map(function ($row) {
            return [
                'id' => (int) $row->id,
                'title' => (string) $row->title,
                'category_name' => $row->category_name,
                'author' => (string) $row->author,
                'status' => (string) $row->status,
                'is_pinned' => (bool) $row->is_pinned,
                'view_count' => (int) $row->view_count,
                'published_at' => $this->iso($row->published_at),
            ];
        })->values()->all();

        return $this->success($request, [
            'items' => $items,
            'pagination' => $this->pagination($page, $pageSize, $total),
        ]);
    }

    /**
     * A-ART-06 文章详情
     */
    public function show(Request $request, $id): JsonResponse
    {
        $articleId = (int) $id;
        $article = DB::table('science_articles')
            ->where('id', $articleId)
            ->whereNull('deleted_at')
            ->first();

        if ($article === null) {
            return $this->error($request, 404, 40401, '文章不存在');
        }

        $favoriteCount = (int) DB::table('science_article_favorites')
            ->where('science_article_id', $articleId)
            ->count();

        return $this->success($request, [
            'id' => (int) $article->id,
            'category_id' => (int) $article->category_id,
            'title' => (string) $article->title,
            'cover_image_path' => $article->cover_image_path,
            'summary' => $article->summary,
            'content' => (string) $article->content,
            'author' => (string) $article->author,
            'status' => (string) $article->status,
            'is_pinned' => (bool) $article->is_pinned,
            'published_at' => $this->iso($article->published_at),
            'view_count' => (int) $article->view_count,
            'favorite_count' => $favoriteCount,
        ]);
    }

    /**
     * A-ART-07 新增文章
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'category_id' => ['required', 'integer', 'min:1', 'exists:science_article_categories,id'],
            'title' => ['required', 'string', 'max:200'],
            'content' => ['required', 'string'],
            'author' => ['required', 'string', 'max:150'],
            'cover_image_path' => ['sometimes', 'nullable', 'string', 'max:500'],
            'summary' => ['sometimes', 'nullable', 'string', 'max:500'],
            'status' => ['sometimes', 'nullable', 'in:draft,published,offline'],
            'is_pinned' => ['sometimes', 'nullable', 'boolean'],
            'published_at' => ['sometimes', 'nullable', 'date'],
        ]);

        $title = $this->cleanRequiredName($validated['title'], 'title');
        $author = $this->cleanRequiredName($validated['author'], 'author');

        if (trim($validated['content']) === '') {
            throw ValidationException::withMessages([
                'content' => ['正文内容不能为空'],
            ]);
        }

        $categoryId = (int) $validated['category_id'];
        $status = $validated['status'] ?? 'draft';
        $category = DB::table('science_article_categories')->where('id', $categoryId)->first();

        if ($category === null) {
            throw ValidationException::withMessages([
                'category_id' => ['分类不存在'],
            ]);
        }

        if ($status === 'published' && ! (bool) $category->is_enabled) {
            return $this->error($request, 409, 40901, '所属分类已禁用，不能发布');
        }

        $isPinned = array_key_exists('is_pinned', $validated) && $validated['is_pinned'] !== null
            ? filter_var($validated['is_pinned'], FILTER_VALIDATE_BOOLEAN)
            : false;

        $publishedAt = ! empty($validated['published_at'])
            ? Carbon::parse($validated['published_at'])
            : null;

        if ($status === 'published' && $publishedAt === null) {
            $publishedAt = now();
        }

        $content = HtmlSanitizer::sanitize($validated['content']);
        $now = now();

        $articleId = DB::transaction(function () use (
            $request,
            $categoryId,
            $title,
            $content,
            $author,
            $validated,
            $status,
            $isPinned,
            $publishedAt,
            $now
        ) {
            $id = (int) DB::table('science_articles')->insertGetId([
                'category_id' => $categoryId,
                'title' => $title,
                'cover_image_path' => $validated['cover_image_path'] ?? null,
                'summary' => $validated['summary'] ?? null,
                'content' => $content,
                'author' => $author,
                'status' => $status,
                'is_pinned' => $isPinned,
                'published_at' => $publishedAt,
                'view_count' => 0,
                'created_at' => $now,
                'updated_at' => $now,
                'deleted_at' => null,
            ]);

            $this->logOperation(
                $request,
                'article',
                'create',
                '新增文章：'.$title,
                'science_article',
                $id,
                [
                    'category_id' => $categoryId,
                    'title' => $title,
                    'status' => $status,
                    'is_pinned' => $isPinned,
                ]
            );

            return $id;
        });

        return $this->success($request, [
            'id' => $articleId,
            'title' => $title,
            'status' => $status,
            'published_at' => $this->iso($publishedAt),
        ]);
    }

    /**
     * A-ART-08 修改文章
     */
    public function update(Request $request, $id): JsonResponse
    {
        if ($request->exists('status') || $request->exists('published_at')) {
            throw ValidationException::withMessages([
                'status' => ['不得在此接口提交状态或发布时间'],
            ]);
        }

        $validated = $request->validate([
            'category_id' => ['sometimes', 'required', 'integer', 'min:1', 'exists:science_article_categories,id'],
            'title' => ['sometimes', 'required', 'string', 'max:200'],
            'cover_image_path' => ['sometimes', 'nullable', 'string', 'max:500'],
            'summary' => ['sometimes', 'nullable', 'string', 'max:500'],
            'content' => ['sometimes', 'required', 'string'],
            'author' => ['sometimes', 'required', 'string', 'max:150'],
            'is_pinned' => ['sometimes', 'required', 'boolean'],
        ]);

        if ($validated === []) {
            throw ValidationException::withMessages([
                'title' => ['至少提交一项可修改字段'],
            ]);
        }

        $articleId = (int) $id;
        $article = DB::table('science_articles')
            ->where('id', $articleId)
            ->whereNull('deleted_at')
            ->first();

        if ($article === null) {
            return $this->error($request, 404, 40401, '文章不存在');
        }

        if ((string) $article->status === 'published' && $article->published_at === null) {
            return $this->error($request, 409, 40901, '已发布文章缺少发布时间');
        }

        $updates = [];

        if (array_key_exists('category_id', $validated)) {
            $category = DB::table('science_article_categories')
                ->where('id', (int) $validated['category_id'])
                ->first();

            if ($category === null) {
                throw ValidationException::withMessages([
                    'category_id' => ['分类不存在'],
                ]);
            }

            if (! (bool) $category->is_enabled) {
                return $this->error($request, 409, 40901, '所属分类已禁用，不能使用');
            }

            $updates['category_id'] = (int) $validated['category_id'];
        }

        if (array_key_exists('title', $validated)) {
            $updates['title'] = $this->cleanRequiredName($validated['title'], 'title');
        }

        if (array_key_exists('cover_image_path', $validated)) {
            $updates['cover_image_path'] = $validated['cover_image_path'];
        }

        if (array_key_exists('summary', $validated)) {
            $updates['summary'] = $validated['summary'];
        }

        if (array_key_exists('content', $validated)) {
            if (trim($validated['content']) === '') {
                throw ValidationException::withMessages([
                    'content' => ['正文内容不能为空'],
                ]);
            }

            $updates['content'] = HtmlSanitizer::sanitize($validated['content']);
        }

        if (array_key_exists('author', $validated)) {
            $updates['author'] = $this->cleanRequiredName($validated['author'], 'author');
        }

        if (array_key_exists('is_pinned', $validated)) {
            $updates['is_pinned'] = filter_var($validated['is_pinned'], FILTER_VALIDATE_BOOLEAN);
        }

        $updates['updated_at'] = now();

        DB::transaction(function () use ($request, $articleId, $updates) {
            DB::table('science_articles')->where('id', $articleId)->update($updates);

            $this->logOperation(
                $request,
                'article',
                'update',
                '修改文章：'.$articleId,
                'science_article',
                $articleId,
                $updates
            );
        });

        $title = $updates['title'] ?? (string) $article->title;

        return $this->success($request, [
            'id' => $articleId,
            'updated' => true,
            'title' => $title,
        ]);
    }

    /**
     * A-ART-09 文章发布/下架状态
     */
    public function updateStatus(Request $request, $id): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['required', 'in:draft,published,offline'],
            'published_at' => ['sometimes', 'nullable', 'date'],
        ]);

        $articleId = (int) $id;
        $article = DB::table('science_articles')
            ->where('id', $articleId)
            ->whereNull('deleted_at')
            ->first();

        if ($article === null) {
            return $this->error($request, 404, 40401, '文章不存在');
        }

        $status = (string) $validated['status'];

        if ($status === 'published') {
            $category = DB::table('science_article_categories')
                ->where('id', (int) $article->category_id)
                ->first();

            if ($category === null || ! (bool) $category->is_enabled) {
                return $this->error($request, 409, 40901, '所属分类已禁用，不能发布');
            }
        }

        if (array_key_exists('published_at', $validated) && $validated['published_at'] !== null) {
            $publishedAt = Carbon::parse($validated['published_at']);
        } else {
            $publishedAt = $article->published_at !== null
                ? Carbon::parse($article->published_at)
                : null;
        }

        if ($status === 'published' && $publishedAt === null) {
            $publishedAt = now();
        }

        $now = now();

        DB::transaction(function () use ($request, $articleId, $status, $publishedAt, $now) {
            DB::table('science_articles')->where('id', $articleId)->update([
                'status' => $status,
                'published_at' => $publishedAt,
                'updated_at' => $now,
            ]);

            $this->logOperation(
                $request,
                'article',
                'status',
                '修改文章发布状态：'.$articleId,
                'science_article',
                $articleId,
                [
                    'status' => $status,
                    'published_at' => $publishedAt?->toIso8601String(),
                ]
            );
        });

        return $this->success($request, [
            'id' => $articleId,
            'status' => $status,
            'published_at' => $this->iso($publishedAt),
        ]);
    }

    /**
     * A-ART-10 删除文章
     */
    public function destroy(Request $request, $id): JsonResponse
    {
        $articleId = (int) $id;
        $article = DB::table('science_articles')->where('id', $articleId)->first();

        if ($article === null) {
            return $this->error($request, 404, 40401, '文章不存在');
        }

        if ($article->deleted_at !== null) {
            return $this->success($request, [
                'id' => $articleId,
                'deleted' => true,
                'history_preserved' => true,
            ]);
        }

        $now = now();

        DB::transaction(function () use ($request, $articleId, $article, $now) {
            DB::table('science_articles')->where('id', $articleId)->update([
                'deleted_at' => $now,
                'updated_at' => $now,
            ]);

            $this->logOperation(
                $request,
                'article',
                'delete',
                '删除文章：'.$article->title,
                'science_article',
                $articleId,
                ['title' => $article->title]
            );
        });

        return $this->success($request, [
            'id' => $articleId,
            'deleted' => true,
            'history_preserved' => true,
        ]);
    }

    /**
     * A-ART-11 文章浏览与收藏数据
     */
    public function engagement(Request $request, $id): JsonResponse
    {
        $validated = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1'],
            'page_size' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        $articleId = (int) $id;
        $article = DB::table('science_articles')
            ->where('id', $articleId)
            ->whereNull('deleted_at')
            ->first(['id', 'view_count']);

        if ($article === null) {
            return $this->error($request, 404, 40401, '文章不存在');
        }

        $page = (int) ($validated['page'] ?? 1);
        $pageSize = (int) ($validated['page_size'] ?? 20);
        $favoriteCount = (int) DB::table('science_article_favorites')
            ->where('science_article_id', $articleId)
            ->count();

        $rows = DB::table('science_article_favorites as f')
            ->join('users as u', 'u.id', '=', 'f.user_id')
            ->where('f.science_article_id', $articleId)
            ->select([
                'f.user_id',
                'u.nickname',
                'f.created_at AS favorited_at',
            ])
            ->orderByDesc('f.created_at')
            ->offset(($page - 1) * $pageSize)
            ->limit($pageSize)
            ->get();

        $items = $rows->map(function ($row) {
            return [
                'user_id' => (int) $row->user_id,
                'nickname' => (string) $row->nickname,
                'favorited_at' => $this->iso($row->favorited_at),
            ];
        })->values()->all();

        return $this->success($request, [
            'article_id' => (int) $article->id,
            'view_count' => (int) $article->view_count,
            'favorite_count' => $favoriteCount,
            'items' => $items,
            'pagination' => $this->pagination($page, $pageSize, $favoriteCount),
        ]);
    }

    private function cleanRequiredName($value, string $field): string
    {
        $trimmed = trim((string) $value);
        if ($trimmed === '') {
            throw ValidationException::withMessages([
                $field => ['不能为空'],
            ]);
        }

        return $trimmed;
    }

    private function categoryNameExists(string $name, ?int $excludeId = null): bool
    {
        $query = DB::table('science_article_categories')->where('name', $name);

        if ($excludeId !== null) {
            $query->where('id', '<>', $excludeId);
        }

        return $query->exists();
    }

    private function resolveAdmin(Request $request): ?AdminUser
    {
        $candidates = [];

        foreach ([null, 'admin', 'admin_user'] as $guard) {
            try {
                $candidates[] = $guard === null
                    ? $request->user()
                    : $request->user($guard);
            } catch (Throwable) {
                // Ignore guards that are not configured.
            }
        }

        foreach ($candidates as $candidate) {
            if ($candidate instanceof AdminUser) {
                return $candidate;
            }
        }

        return null;
    }

    private function logOperation(
        Request $request,
        string $module,
        string $action,
        string $summary,
        string $targetType,
        int $targetId,
        ?array $detail = null
    ): void {
        $admin = $this->resolveAdmin($request);
        if ($admin === null) {
            return;
        }

        app(OperationLogService::class)->recordBusinessOperation(
            $admin,
            $module,
            $action,
            $summary,
            $targetType,
            $targetId,
            $detail,
            $request
        );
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
