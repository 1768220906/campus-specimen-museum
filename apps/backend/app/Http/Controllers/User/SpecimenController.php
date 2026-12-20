<?php

namespace App\Http\Controllers\User;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\ScienceArticleFavorite;
use App\Models\Specimen;
use App\Models\SpecimenCategory;
use App\Models\SpecimenFavorite;
use App\Models\User;
use App\Services\ViewCountService;
use App\Support\ApiResponse;
use Illuminate\Database\Eloquent\Builder as EloquentBuilder;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class SpecimenController extends Controller
{
    public function __construct(
        private readonly ViewCountService $viewCountService,
    ) {}

    /**
     * U-SP-01 标本分类列表
     */
    public function categories(): JsonResponse
    {
        $categories = SpecimenCategory::query()
            ->where('is_enabled', true)
            ->withCount([
                'specimens' => static function (EloquentBuilder $query): void {
                    $query->where('display_status', 'published');
                },
            ])
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        $items = $categories->map(fn (SpecimenCategory $category): array => [
            'id' => (int) $category->id,
            'name' => $category->name,
            'code' => $category->code,
            'image_url' => $this->fileUrl($category->image_path),
            'description' => $category->description,
            'specimen_count' => (int) $category->specimens_count,
            'sort_order' => (int) $category->sort_order,
        ])->values()->all();

        return ApiResponse::success(['items' => $items]);
    }

    /**
     * U-SP-02 标本列表、筛选与热门排序
     */
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1', 'max:100'],
            'category_id' => ['nullable', 'integer', 'min:1'],
            'keyword' => ['nullable', 'string', 'max:100'],
            'borrowable' => ['nullable', Rule::in(['0', '1', 0, 1, 'true', 'false', true, false])],
            'sort_by' => ['nullable', 'string', Rule::in(['default', 'created_at', 'view_count', 'name'])],
            'sort_order' => ['nullable', 'string', Rule::in(['asc', 'desc'])],
        ], [
            'sort_by.in' => '不支持的排序字段',
            'sort_order.in' => '不支持的排序方向',
            'borrowable.in' => 'borrowable仅支持0、1、true或false',
        ]);

        $page = (int) ($validated['page'] ?? 1);
        $pageSize = (int) ($validated['page_size'] ?? 20);

        $categoryId = isset($validated['category_id']) ? (int) $validated['category_id'] : null;
        if ($categoryId !== null) {
            $categoryExists = SpecimenCategory::query()
                ->whereKey($categoryId)
                ->where('is_enabled', true)
                ->exists();

            if (! $categoryExists) {
                throw ValidationException::withMessages([
                    'category_id' => ['分类不存在或未启用'],
                ]);
            }
        }

        $keyword = isset($validated['keyword']) ? trim((string) $validated['keyword']) : '';

        $sortBy = (string) ($validated['sort_by'] ?? 'created_at');
        if ($sortBy === 'default') {
            $sortBy = 'created_at';
        }
        $sortOrder = strtolower((string) ($validated['sort_order'] ?? 'desc'));

        $query = Specimen::query()
            ->with([
                'category',
                'images' => static function ($query): void {
                    $query->orderByDesc('is_cover')
                        ->orderBy('sort_order')
                        ->orderBy('id');
                },
            ])
            ->withCount('favorites')
            ->where('display_status', 'published');

        if ($categoryId !== null) {
            $query->where('category_id', $categoryId);
        }

        if ($keyword !== '') {
            $pattern = '%'.$keyword.'%';
            $query->where(static function (EloquentBuilder $subQuery) use ($pattern): void {
                $subQuery->where('name', 'ilike', $pattern)
                    ->orWhere('specimen_code', 'ilike', $pattern)
                    ->orWhere('scientific_name', 'ilike', $pattern)
                    ->orWhere('aliases', 'ilike', $pattern);
            });
        }

        if ($this->toBool($validated['borrowable'] ?? false)) {
            $query->where('allow_borrow', true)
                ->where('available_quantity', '>', 0);
        }

        if ($sortBy === 'view_count') {
            $query->orderBy('view_count', $sortOrder)
                ->orderBy('favorites_count', $sortOrder === 'desc' ? 'desc' : 'asc')
                ->orderBy('id', 'asc');
        } elseif ($sortBy === 'name') {
            $query->orderBy('name', $sortOrder)
                ->orderBy('id', $sortOrder);
        } else {
            $query->orderBy('created_at', $sortOrder)
                ->orderBy('id', $sortOrder);
        }

        $paginator = $query->paginate($pageSize, ['*'], 'page', $page);

        $user = $this->optionalUser($request);
        $favoriteIds = [];
        if ($user !== null) {
            $specimenIds = collect($paginator->items())->pluck('id')->all();
            if ($specimenIds !== []) {
                $favoriteIds = SpecimenFavorite::query()
                    ->where('user_id', $user->id)
                    ->whereIn('specimen_id', $specimenIds)
                    ->pluck('specimen_id')
                    ->map(static fn ($value): int => (int) $value)
                    ->all();
            }
        }

        return ApiResponse::paginated(
            $paginator,
            function (Specimen $specimen) use ($favoriteIds): array {
                $cover = $specimen->images->first();

                return [
                    'id' => (int) $specimen->id,
                    'specimen_code' => $specimen->specimen_code,
                    'name' => $specimen->name,
                    'scientific_name' => $specimen->scientific_name,
                    'category' => [
                        'id' => (int) $specimen->category_id,
                        'name' => $specimen->category?->name,
                    ],
                    'cover_url' => $this->fileUrl($cover?->image_path),
                    'view_count' => (int) $specimen->view_count,
                    'favorite_count' => (int) $specimen->favorites_count,
                    'is_favorite' => in_array((int) $specimen->id, $favoriteIds, true),
                    'borrowable' => (bool) $specimen->allow_borrow,
                    'available_quantity' => (int) $specimen->available_quantity,
                    'borrow_status' => $this->borrowStatus($specimen),
                ];
            },
        );
    }

    /**
     * U-SP-03 标本搜索
     */
    public function search(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'keyword' => ['required', 'string', 'max:100'],
            'category_id' => ['nullable', 'integer', 'min:1'],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1', 'max:100'],
        ], [
            'keyword.required' => '关键词不能为空',
            'keyword.string' => '关键词必须为字符串',
            'keyword.max' => '关键词长度不能超过100个字符',
        ]);

        $keyword = trim((string) $validated['keyword']);
        if ($keyword === '') {
            throw ValidationException::withMessages([
                'keyword' => ['关键词不能为空'],
            ]);
        }

        $page = (int) ($validated['page'] ?? 1);
        $pageSize = (int) ($validated['page_size'] ?? 20);

        $query = Specimen::query()
            ->with([
                'category',
                'images' => static function ($query): void {
                    $query->orderByDesc('is_cover')
                        ->orderBy('sort_order')
                        ->orderBy('id');
                },
            ])
            ->where('display_status', 'published');

        if (isset($validated['category_id'])) {
            $query->where('category_id', (int) $validated['category_id']);
        }

        $pattern = '%'.$keyword.'%';
        $query->where(static function (EloquentBuilder $subQuery) use ($pattern): void {
            $subQuery->where('name', 'ilike', $pattern)
                ->orWhere('specimen_code', 'ilike', $pattern)
                ->orWhere('scientific_name', 'ilike', $pattern)
                ->orWhere('aliases', 'ilike', $pattern);
        });

        $query->orderByDesc('created_at')->orderByDesc('id');

        $paginator = $query->paginate($pageSize, ['*'], 'page', $page);

        $user = $this->optionalUser($request);
        $favoriteIds = [];
        if ($user !== null) {
            $specimenIds = collect($paginator->items())->pluck('id')->all();
            if ($specimenIds !== []) {
                $favoriteIds = SpecimenFavorite::query()
                    ->where('user_id', $user->id)
                    ->whereIn('specimen_id', $specimenIds)
                    ->pluck('specimen_id')
                    ->map(static fn ($value): int => (int) $value)
                    ->all();
            }
        }

        return ApiResponse::paginated(
            $paginator,
            function (Specimen $specimen) use ($favoriteIds): array {
                $cover = $specimen->images->first();

                return [
                    'id' => (int) $specimen->id,
                    'specimen_code' => $specimen->specimen_code,
                    'name' => $specimen->name,
                    'scientific_name' => $specimen->scientific_name,
                    'category_name' => $specimen->category?->name,
                    'cover_url' => $this->fileUrl($cover?->image_path),
                    'is_favorite' => in_array((int) $specimen->id, $favoriteIds, true),
                ];
            },
        );
    }

    /**
     * U-SP-04 标本详情与详情浏览量
     */
    public function show(Request $request, string $id): JsonResponse
    {
        $specimenId = $this->parsePositiveId($id, 'id');

        $specimen = Specimen::query()
            ->with([
                'category',
                'images' => static function ($query): void {
                    $query->orderByDesc('is_cover')
                        ->orderBy('sort_order')
                        ->orderBy('id');
                },
            ])
            ->where('display_status', 'published')
            ->find($specimenId);

        if (! $specimen instanceof Specimen) {
            throw ApiException::fromCode(ErrorCode::NOT_FOUND, '标本不存在或已下架');
        }

        $user = $this->optionalUser($request);
        $viewResult = $this->viewCountService->record('specimen', (int) $specimen->id, $request);

        if ($user !== null) {
            $now = now();
            DB::table('specimen_browse_histories')->upsert(
                [[
                    'user_id' => $user->id,
                    'specimen_id' => $specimen->id,
                    'last_viewed_at' => $now,
                    'view_count' => 1,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]],
                ['user_id', 'specimen_id'],
                [
                    'last_viewed_at' => $now,
                    'view_count' => DB::raw('specimen_browse_histories.view_count + 1'),
                    'updated_at' => $now,
                ],
            );
        }

        if ($viewResult['counted']) {
            $specimen->refresh();
        }

        $favoriteCount = SpecimenFavorite::query()
            ->where('specimen_id', $specimen->id)
            ->count();

        $isFavorite = $user !== null && SpecimenFavorite::query()
            ->where('user_id', $user->id)
            ->where('specimen_id', $specimen->id)
            ->exists();

        $images = $specimen->images->map(fn ($image): array => [
            'id' => (int) $image->id,
            'image_url' => $this->fileUrl($image->image_path),
            'sort_order' => (int) $image->sort_order,
            'is_cover' => (bool) $image->is_cover,
        ])->values()->all();

        $data = [
            'id' => (int) $specimen->id,
            'specimen_code' => $specimen->specimen_code,
            'name' => $specimen->name,
            'scientific_name' => $specimen->scientific_name,
            'aliases' => $specimen->aliases,
            'category' => [
                'id' => (int) $specimen->category_id,
                'name' => $specimen->category?->name,
            ],
            'collection_location' => $specimen->collection_location,
            'collection_date' => $specimen->collection_date?->format('Y-m-d'),
            'collector' => $specimen->collector,
            'specimen_source' => $specimen->specimen_source,
            'morphology' => $specimen->morphology,
            'science_value' => $specimen->science_value,
            'popular_intro' => $specimen->popular_intro,
            'preservation_method' => $specimen->preservation_method,
            'storage_location' => $specimen->storage_location,
            'total_quantity' => (int) $specimen->total_quantity,
            'available_quantity' => (int) $specimen->available_quantity,
            'borrowed_quantity' => (int) $specimen->borrowed_quantity,
            'abnormal_pending_quantity' => (int) $specimen->abnormal_pending_quantity,
            'allow_borrow' => (bool) $specimen->allow_borrow,
            'display_status' => $specimen->display_status,
            'view_count' => (int) $specimen->view_count,
            'favorite_count' => (int) $favoriteCount,
            'is_favorite' => $isFavorite,
            'images' => $images,
        ];

        $response = ApiResponse::success($data);

        if ($viewResult['visitor_id'] !== null) {
            $response->headers->set('X-Visitor-Id', $viewResult['visitor_id']);
        }

        return $response;
    }

    /**
     * U-SP-05 收藏标本
     */
    public function favorite(Request $request, string $id): JsonResponse
    {
        $user = $this->requireUser($request);
        $specimenId = $this->parsePositiveId($id, 'id');

        $specimen = Specimen::query()
            ->where('display_status', 'published')
            ->find($specimenId);

        if (! $specimen instanceof Specimen) {
            throw ApiException::fromCode(ErrorCode::NOT_FOUND, '标本不存在或已下架');
        }

        DB::table('specimen_favorites')->insertOrIgnore([
            'user_id' => $user->id,
            'specimen_id' => $specimen->id,
            'created_at' => now(),
        ]);

        $favorite = SpecimenFavorite::query()
            ->where('user_id', $user->id)
            ->where('specimen_id', $specimen->id)
            ->first();

        return ApiResponse::success([
            'specimen_id' => (int) $specimen->id,
            'is_favorite' => true,
            'favorited_at' => $this->isoDate($favorite?->created_at ?? now()),
        ]);
    }

    /**
     * U-SP-06 取消收藏标本
     */
    public function unfavorite(Request $request, string $id): JsonResponse
    {
        $user = $this->requireUser($request);
        $specimenId = $this->parsePositiveId($id, 'id');

        SpecimenFavorite::query()
            ->where('user_id', $user->id)
            ->where('specimen_id', $specimenId)
            ->delete();

        return ApiResponse::success([
            'specimen_id' => $specimenId,
            'is_favorite' => false,
        ]);
    }

    /**
     * U-SP-07 我的收藏列表
     */
    public function myFavorites(Request $request): JsonResponse
    {
        $user = $this->requireUser($request);

        $validated = $request->validate([
            'target_type' => ['required', 'string', Rule::in(['specimen', 'article'])],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1', 'max:100'],
        ], [
            'target_type.required' => 'target_type不能为空',
            'target_type.in' => '必须为specimen或article',
        ]);

        $targetType = (string) $validated['target_type'];
        $page = (int) ($validated['page'] ?? 1);
        $pageSize = (int) ($validated['page_size'] ?? 20);

        if ($targetType === 'specimen') {
            $query = DB::table('specimen_favorites as f')
                ->leftJoin('specimens as s', 's.id', '=', 'f.specimen_id')
                ->leftJoin('specimen_categories as c', 'c.id', '=', 's.category_id')
                ->where('f.user_id', $user->id)
                ->selectRaw(
                    'f.specimen_id as target_id, '
                    .'s.name as title, '
                    .'(SELECT si.image_path FROM specimen_images si WHERE si.specimen_id = f.specimen_id '
                    .'ORDER BY CASE WHEN si.is_cover THEN 0 ELSE 1 END, si.sort_order ASC, si.id ASC LIMIT 1) as cover_path, '
                    .'c.name as category_name, '
                    ."CASE WHEN s.id IS NOT NULL AND s.deleted_at IS NULL AND s.display_status = 'published' THEN 1 ELSE 0 END as is_available, "
                    .'f.created_at as favorited_at'
                )
                ->orderByDesc('f.created_at')
                ->orderByDesc('f.specimen_id');

            $paginator = $query->paginate($pageSize, ['*'], 'page', $page);
        } else {
            $query = DB::table('science_article_favorites as f')
                ->leftJoin('science_articles as a', 'a.id', '=', 'f.science_article_id')
                ->leftJoin('science_article_categories as c', 'c.id', '=', 'a.category_id')
                ->where('f.user_id', $user->id)
                ->selectRaw(
                    'f.science_article_id as target_id, '
                    .'a.title as title, '
                    .'a.cover_image_path as cover_path, '
                    .'c.name as category_name, '
                    ."CASE WHEN a.id IS NOT NULL AND a.deleted_at IS NULL AND a.status = 'published' THEN 1 ELSE 0 END as is_available, "
                    .'f.created_at as favorited_at'
                )
                ->orderByDesc('f.created_at')
                ->orderByDesc('f.science_article_id');

            $paginator = $query->paginate($pageSize, ['*'], 'page', $page);
        }

        return ApiResponse::paginated(
            $paginator,
            fn (object $row): array => [
                'target_id' => (int) $row->target_id,
                'title' => $row->title,
                'cover_url' => $this->fileUrl($row->cover_path),
                'category_name' => $row->category_name,
                'is_available' => $this->toBool($row->is_available),
                'favorited_at' => $this->isoDate($row->favorited_at),
            ],
            '获取成功',
            ['target_type' => $targetType],
        );
    }

    /**
     * U-SP-08 我的浏览记录
     */
    public function browseHistory(Request $request): JsonResponse
    {
        $user = $this->requireUser($request);

        $validated = $request->validate([
            'target_type' => ['nullable', 'string', Rule::in(['all', 'specimen', 'article'])],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1', 'max:100'],
        ], [
            'target_type.in' => 'target_type必须为all、specimen或article',
        ]);

        $targetType = (string) ($validated['target_type'] ?? 'all');
        $page = (int) ($validated['page'] ?? 1);
        $pageSize = (int) ($validated['page_size'] ?? 20);

        $specimenQuery = DB::table('specimen_browse_histories as h')
            ->leftJoin('specimens as s', 's.id', '=', 'h.specimen_id')
            ->leftJoin('specimen_categories as c', 'c.id', '=', 's.category_id')
            ->where('h.user_id', $user->id)
            ->selectRaw(
                "'specimen' as target_type, "
                .'h.specimen_id as target_id, '
                .'s.name as title, '
                .'c.name as subtitle, '
                .'h.last_viewed_at as last_viewed_at, '
                .'h.view_count as personal_view_count, '
                ."CASE WHEN s.id IS NOT NULL AND s.deleted_at IS NULL AND s.display_status = 'published' THEN 1 ELSE 0 END as is_available"
            );

        $articleQuery = DB::table('science_article_browse_histories as h')
            ->leftJoin('science_articles as a', 'a.id', '=', 'h.science_article_id')
            ->leftJoin('science_article_categories as c', 'c.id', '=', 'a.category_id')
            ->where('h.user_id', $user->id)
            ->selectRaw(
                "'article' as target_type, "
                .'h.science_article_id as target_id, '
                .'a.title as title, '
                .'c.name as subtitle, '
                .'h.last_viewed_at as last_viewed_at, '
                .'h.view_count as personal_view_count, '
                ."CASE WHEN a.id IS NOT NULL AND a.deleted_at IS NULL AND a.status = 'published' THEN 1 ELSE 0 END as is_available"
            );

        if ($targetType === 'specimen') {
            $source = $specimenQuery;
        } elseif ($targetType === 'article') {
            $source = $articleQuery;
        } else {
            $source = $specimenQuery->unionAll($articleQuery);
        }

        $paginator = DB::query()
            ->fromSub($source, 'browse_history_union')
            ->orderByDesc('last_viewed_at')
            ->orderByDesc('target_id')
            ->paginate($pageSize, ['*'], 'page', $page);

        return ApiResponse::paginated(
            $paginator,
            fn (object $row): array => [
                'target_type' => $row->target_type,
                'target_id' => (int) $row->target_id,
                'title' => $row->title,
                'subtitle' => $row->subtitle,
                'last_viewed_at' => $this->isoDate($row->last_viewed_at),
                'personal_view_count' => (int) $row->personal_view_count,
                'is_available' => $this->toBool($row->is_available),
            ],
        );
    }

    /**
     * U-SP-09 清空浏览记录
     */
    public function clearBrowseHistory(Request $request): JsonResponse
    {
        $user = $this->requireUser($request);

        $validated = $request->validate([
            'target_type' => ['nullable', 'string', Rule::in(['all', 'specimen', 'article'])],
        ], [
            'target_type.in' => 'target_type必须为all、specimen或article',
        ]);

        $targetType = (string) ($validated['target_type'] ?? 'all');
        $deletedSpecimen = 0;
        $deletedArticle = 0;

        DB::transaction(function () use ($user, $targetType, &$deletedSpecimen, &$deletedArticle): void {
            if ($targetType === 'all' || $targetType === 'specimen') {
                $deletedSpecimen = DB::table('specimen_browse_histories')
                    ->where('user_id', $user->id)
                    ->delete();
            }

            if ($targetType === 'all' || $targetType === 'article') {
                $deletedArticle = DB::table('science_article_browse_histories')
                    ->where('user_id', $user->id)
                    ->delete();
            }
        });

        return ApiResponse::success([
            'target_type' => $targetType,
            'deleted_specimen' => $deletedSpecimen,
            'deleted_article' => $deletedArticle,
            'content_view_count_changed' => false,
        ]);
    }

    private function optionalUser(Request $request): ?User
    {
        $user = $request->user('mini_user');

        return $user instanceof User ? $user : null;
    }

    private function requireUser(Request $request): User
    {
        $user = $this->optionalUser($request);

        if ($user === null) {
            throw ApiException::fromCode(ErrorCode::UNAUTHENTICATED);
        }

        return $user;
    }

    private function parsePositiveId(string $raw, string $field): int
    {
        $value = trim($raw);

        if ($value === '' || ! ctype_digit($value) || strlen($value) > 18 || (int) $value <= 0) {
            throw ValidationException::withMessages([
                $field => ['ID必须为正整数'],
            ]);
        }

        return (int) $value;
    }

    private function borrowStatus(Specimen $specimen): string
    {
        if (! $specimen->allow_borrow) {
            return 'museum_only';
        }

        if ((int) $specimen->available_quantity <= 0) {
            return 'out_of_stock';
        }

        return 'available';
    }

    private function fileUrl(?string $path): ?string
    {
        if ($path === null) {
            return null;
        }

        $path = trim($path);
        if ($path === '') {
            return null;
        }

        if (preg_match('#^https?://#i', $path) === 1 || str_starts_with($path, '/')) {
            return $path;
        }

        return Storage::disk((string) config('museum.public_disk', 'public'))->url($path);
    }

    private function isoDate(mixed $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        if ($value instanceof \DateTimeInterface) {
            return Carbon::instance($value)->toIso8601String();
        }

        return Carbon::parse((string) $value)->toIso8601String();
    }

    private function toBool(mixed $value): bool
    {
        return $value === true
            || $value === 1
            || $value === '1'
            || $value === 't'
            || $value === 'true';
    }
}
