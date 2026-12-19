<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Services\OperationLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class BannerController extends Controller
{
    /** @var list<string> */
    private const TARGET_TYPES = ['none', 'announcement', 'activity', 'article', 'specimen'];

    /** @var array<string, string> */
    private const TARGET_COLUMNS = [
        'announcement' => 'announcement_id',
        'activity' => 'activity_id',
        'article' => 'science_article_id',
        'specimen' => 'specimen_id',
    ];

    /** @var array<string, string> */
    private const TARGET_TABLES = [
        'announcement' => 'announcements',
        'activity' => 'activities',
        'article' => 'science_articles',
        'specimen' => 'specimens',
    ];

    public function __construct(private readonly OperationLogService $operationLogs)
    {
    }

    /**
     * A-BAN-01 轮播图列表
     */
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'is_enabled' => ['nullable', 'boolean'],
            'target_type' => ['nullable', 'string', Rule::in(self::TARGET_TYPES)],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $page = (int) ($data['page'] ?? 1);
        $pageSize = (int) ($data['page_size'] ?? 20);

        $query = DB::table('banners')->whereNull('deleted_at');

        if (array_key_exists('is_enabled', $data) && $data['is_enabled'] !== null) {
            $query->where('is_enabled', $this->asBool($data['is_enabled']));
        }

        if (($data['target_type'] ?? null) !== null && $data['target_type'] !== '') {
            $query->where('target_type', $data['target_type']);
        }

        $total = (clone $query)->count();

        $rows = $query
            ->orderBy('sort_order')
            ->orderBy('id')
            ->forPage($page, $pageSize)
            ->get();

        $items = [];
        foreach ($rows as $row) {
            $targetId = $this->extractTargetId($row);
            $items[] = [
                'id' => (int) $row->id,
                'title' => $row->title,
                'image_url' => $row->image_path,
                'target_type' => $row->target_type,
                'target_id' => $targetId,
                'target_summary' => $this->targetSummary((string) $row->target_type, $targetId),
                'sort_order' => (int) $row->sort_order,
                'is_enabled' => $this->asBool($row->is_enabled),
            ];
        }

        return response()->json([
            'code' => 200,
            'message' => '获取成功',
            'data' => [
                'items' => $items,
                'pagination' => [
                    'page' => $page,
                    'page_size' => $pageSize,
                    'total' => $total,
                    'total_pages' => $total > 0 ? (int) ceil($total / $pageSize) : 0,
                    'has_more' => ($page * $pageSize) < $total,
                ],
            ],
        ]);
    }

    /**
     * A-BAN-02 新增轮播图
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:120', 'not_regex:/^\s*$/u'],
            'image_path' => ['required', 'string', 'max:500', 'not_regex:/^\s*$/u'],
            'target_type' => ['required', 'string'],
            'target_id' => ['nullable', 'integer', 'min:1', 'required_unless:target_type,none'],
            'sort_order' => ['sometimes', 'integer', 'min:0'],
            'is_enabled' => ['sometimes', 'boolean'],
        ]);

        $targetType = (string) $data['target_type'];
        if (! in_array($targetType, self::TARGET_TYPES, true)) {
            return $this->error(422, 42208, '跳转类型与目标不合法');
        }

        $targetId = array_key_exists('target_id', $data) && $data['target_id'] !== null
            ? (int) $data['target_id']
            : null;

        if ($targetType === 'none') {
            if ($targetId !== null) {
                return $this->error(422, 42208, '跳转类型与目标不合法');
            }
            $mappedTargetId = null;
        } else {
            if ($targetId === null) {
                return $this->error(422, 42208, '跳转类型与目标不合法');
            }

            if (! $this->targetExists($targetType, $targetId)) {
                return $this->error(404, 40401, '跳转目标不存在');
            }

            $mappedTargetId = $targetId;
        }

        $targetColumn = self::TARGET_COLUMNS[$targetType] ?? null;
        $sortOrder = array_key_exists('sort_order', $data) ? (int) $data['sort_order'] : 0;
        $isEnabled = array_key_exists('is_enabled', $data)
            ? $this->asBool($data['is_enabled'])
            : true;
        $admin = $request->user();

        $id = DB::transaction(function () use (
            $request,
            $data,
            $targetType,
            $targetColumn,
            $mappedTargetId,
            $sortOrder,
            $isEnabled,
            $admin
        ) {
            $now = now();
            $insert = [
                'title' => $data['title'],
                'image_path' => $data['image_path'],
                'target_type' => $targetType,
                'announcement_id' => null,
                'activity_id' => null,
                'science_article_id' => null,
                'specimen_id' => null,
                'sort_order' => $sortOrder,
                'is_enabled' => $isEnabled,
                'created_at' => $now,
                'updated_at' => $now,
                'deleted_at' => null,
            ];

            if ($targetColumn !== null) {
                $insert[$targetColumn] = $mappedTargetId;
            }

            $newId = (int) DB::table('banners')->insertGetId($insert);

            if ($admin !== null) {
                $this->operationLogs->recordBusinessOperation(
                    admin: $admin,
                    module: 'banner',
                    action: 'create',
                    summary: '新增轮播图：'.$data['title'],
                    targetType: 'banner',
                    targetId: $newId,
                    detail: [
                        'title' => $data['title'],
                        'target_type' => $targetType,
                        'target_id' => $mappedTargetId,
                        'sort_order' => $sortOrder,
                        'is_enabled' => $isEnabled,
                    ],
                    request: $request,
                );
            }

            return $newId;
        });

        return response()->json([
            'code' => 200,
            'message' => '获取成功',
            'data' => [
                'id' => $id,
                'title' => $data['title'],
                'target_type' => $targetType,
                'target_id' => $mappedTargetId,
                'sort_order' => $sortOrder,
                'is_enabled' => $isEnabled,
            ],
        ]);
    }

    /**
     * A-BAN-03 修改轮播图
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $banner = DB::table('banners')
            ->where('id', $id)
            ->whereNull('deleted_at')
            ->first();

        if ($banner === null) {
            return $this->error(404, 40401, '轮播图不存在');
        }

        $data = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:120', 'not_regex:/^\s*$/u'],
            'image_path' => ['sometimes', 'required', 'string', 'max:500', 'not_regex:/^\s*$/u'],
            'target_type' => ['sometimes', 'required', 'string'],
            'target_id' => ['sometimes', 'nullable', 'integer', 'min:1'],
            'sort_order' => ['sometimes', 'required', 'integer', 'min:0'],
            'is_enabled' => ['prohibited'],
        ]);

        $allowedKeys = ['title', 'image_path', 'target_type', 'target_id', 'sort_order'];
        if (array_intersect($allowedKeys, array_keys($data)) === []) {
            throw ValidationException::withMessages([
                'title' => ['至少提交一项可修改字段'],
            ]);
        }

        $oldTargetType = (string) $banner->target_type;
        $oldTargetId = $this->extractTargetId($banner);

        $effectiveTargetType = array_key_exists('target_type', $data)
            ? (string) $data['target_type']
            : $oldTargetType;

        if (! in_array($effectiveTargetType, self::TARGET_TYPES, true)) {
            return $this->error(422, 42208, '跳转类型与目标不合法');
        }

        $targetIdProvided = array_key_exists('target_id', $data);
        $providedTargetId = $targetIdProvided && $data['target_id'] !== null
            ? (int) $data['target_id']
            : null;

        if ($effectiveTargetType === 'none') {
            if ($targetIdProvided && $providedTargetId !== null) {
                return $this->error(422, 42208, '跳转类型与目标不合法');
            }
            $effectiveTargetId = null;
        } else {
            $typeChanged = $effectiveTargetType !== $oldTargetType;

            if ($typeChanged && $providedTargetId === null) {
                return $this->error(422, 42208, '跳转类型与目标不合法');
            }

            if ($targetIdProvided && $providedTargetId === null && ! $typeChanged) {
                return $this->error(422, 42208, '跳转类型与目标不合法');
            }

            $effectiveTargetId = $providedTargetId ?? $oldTargetId;

            if ($effectiveTargetId === null) {
                return $this->error(422, 42208, '跳转类型与目标不合法');
            }

            if (! $this->targetExists($effectiveTargetType, $effectiveTargetId)) {
                return $this->error(404, 40401, '跳转目标不存在');
            }
        }

        $updates = [
            'target_type' => $effectiveTargetType,
            'announcement_id' => null,
            'activity_id' => null,
            'science_article_id' => null,
            'specimen_id' => null,
            'updated_at' => now(),
        ];

        $targetColumn = self::TARGET_COLUMNS[$effectiveTargetType] ?? null;
        if ($targetColumn !== null) {
            $updates[$targetColumn] = $effectiveTargetId;
        }

        if (array_key_exists('title', $data)) {
            $updates['title'] = $data['title'];
        }
        if (array_key_exists('image_path', $data)) {
            $updates['image_path'] = $data['image_path'];
        }
        if (array_key_exists('sort_order', $data)) {
            $updates['sort_order'] = (int) $data['sort_order'];
        }

        $admin = $request->user();

        DB::transaction(function () use (
            $request,
            $id,
            $banner,
            $data,
            $updates,
            $effectiveTargetType,
            $effectiveTargetId,
            $admin
        ) {
            DB::table('banners')
                ->where('id', $id)
                ->whereNull('deleted_at')
                ->update($updates);

            if ($admin !== null) {
                $this->operationLogs->recordBusinessOperation(
                    admin: $admin,
                    module: 'banner',
                    action: 'update',
                    summary: '修改轮播图：'.($data['title'] ?? $banner->title),
                    targetType: 'banner',
                    targetId: $id,
                    detail: array_merge(
                        array_diff_key($data, ['image_path' => true]),
                        [
                            'target_type' => $effectiveTargetType,
                            'target_id' => $effectiveTargetId,
                        ],
                    ),
                    request: $request,
                );
            }
        });

        return response()->json([
            'code' => 200,
            'message' => '获取成功',
            'data' => [
                'id' => $id,
                'target_type' => $effectiveTargetType,
                'target_id' => $effectiveTargetId,
                'updated' => true,
            ],
        ]);
    }

    /**
     * A-BAN-04 启用或停用轮播图
     */
    public function updateStatus(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'is_enabled' => ['required', 'boolean'],
        ]);

        $banner = DB::table('banners')
            ->where('id', $id)
            ->whereNull('deleted_at')
            ->first();

        if ($banner === null) {
            return $this->error(404, 40401, '轮播图不存在');
        }

        $isEnabled = $this->asBool($data['is_enabled']);
        $admin = $request->user();

        DB::transaction(function () use ($request, $id, $banner, $isEnabled, $admin) {
            DB::table('banners')
                ->where('id', $id)
                ->whereNull('deleted_at')
                ->update([
                    'is_enabled' => $isEnabled,
                    'updated_at' => now(),
                ]);

            if ($admin !== null) {
                $this->operationLogs->recordBusinessOperation(
                    admin: $admin,
                    module: 'banner',
                    action: 'status',
                    summary: '修改轮播图启停：'.($isEnabled ? '启用' : '停用'),
                    targetType: 'banner',
                    targetId: $id,
                    detail: [
                        'title' => $banner->title,
                        'is_enabled' => $isEnabled,
                    ],
                    request: $request,
                );
            }
        });

        return response()->json([
            'code' => 200,
            'message' => '获取成功',
            'data' => [
                'id' => $id,
                'is_enabled' => $isEnabled,
            ],
        ]);
    }

    /**
     * A-BAN-05 轮播图排序
     */
    public function sort(Request $request): JsonResponse
    {
        $data = $request->validate([
            'items' => ['required', 'array'],
            'items.*.id' => ['required', 'integer', 'min:1'],
            'items.*.sort_order' => ['required', 'integer', 'min:0'],
        ]);

        $items = array_values($data['items']);
        $inputIds = array_map(static fn (array $item): int => (int) $item['id'], $items);

        if (count($inputIds) !== count(array_unique($inputIds))) {
            return $this->error(422, 42201, '排序参数不合法');
        }

        $existingIds = DB::table('banners')
            ->whereNull('deleted_at')
            ->pluck('id')
            ->map(static fn ($value): int => (int) $value)
            ->all();

        $sortedExisting = $existingIds;
        $sortedInput = $inputIds;
        sort($sortedExisting);
        sort($sortedInput);

        if ($sortedExisting !== $sortedInput) {
            return $this->error(422, 42201, '排序参数不合法');
        }

        $admin = $request->user();

        DB::transaction(function () use ($request, $items, $admin) {
            $now = now();

            foreach ($items as $item) {
                DB::table('banners')
                    ->where('id', (int) $item['id'])
                    ->whereNull('deleted_at')
                    ->update([
                        'sort_order' => (int) $item['sort_order'],
                        'updated_at' => $now,
                    ]);
            }

            if ($admin !== null) {
                $this->operationLogs->recordBusinessOperation(
                    admin: $admin,
                    module: 'banner',
                    action: 'sort',
                    summary: '调整轮播图排序',
                    targetType: 'banner',
                    targetId: null,
                    detail: ['items' => $items],
                    request: $request,
                );
            }
        });

        return response()->json([
            'code' => 200,
            'message' => '获取成功',
            'data' => [
                'updated_count' => count($items),
            ],
        ]);
    }

    /**
     * A-BAN-06 删除轮播图
     */
    public function destroy(Request $request, int $id): JsonResponse
    {
        $banner = DB::table('banners')->where('id', $id)->first();

        if ($banner === null) {
            return $this->error(404, 40401, '轮播图不存在');
        }

        // Idempotent: already soft-deleted returns success without another write/log.
        if ($banner->deleted_at !== null) {
            return response()->json([
                'code' => 200,
                'message' => '获取成功',
                'data' => [
                    'id' => $id,
                    'deleted' => true,
                ],
            ]);
        }

        $admin = $request->user();

        DB::transaction(function () use ($request, $id, $banner, $admin) {
            $now = now();
            DB::table('banners')
                ->where('id', $id)
                ->whereNull('deleted_at')
                ->update([
                    'deleted_at' => $now,
                    'updated_at' => $now,
                ]);

            if ($admin !== null) {
                $this->operationLogs->recordBusinessOperation(
                    admin: $admin,
                    module: 'banner',
                    action: 'delete',
                    summary: '删除轮播图：'.$banner->title,
                    targetType: 'banner',
                    targetId: $id,
                    detail: [
                        'title' => $banner->title,
                    ],
                    request: $request,
                );
            }
        });

        return response()->json([
            'code' => 200,
            'message' => '获取成功',
            'data' => [
                'id' => $id,
                'deleted' => true,
            ],
        ]);
    }

    private function extractTargetId(object $row): ?int
    {
        $type = (string) ($row->target_type ?? 'none');
        $column = self::TARGET_COLUMNS[$type] ?? null;

        if ($column === null) {
            return null;
        }

        $value = $row->{$column} ?? null;
        if ($value === null) {
            return null;
        }

        return (int) $value;
    }

    private function targetExists(string $targetType, int $targetId): bool
    {
        $table = self::TARGET_TABLES[$targetType] ?? null;
        if ($table === null) {
            return false;
        }

        return DB::table($table)
            ->where('id', $targetId)
            ->whereNull('deleted_at')
            ->exists();
    }

    private function targetSummary(string $targetType, ?int $targetId): ?string
    {
        if ($targetType === 'none' || $targetId === null) {
            return null;
        }

        $table = self::TARGET_TABLES[$targetType] ?? null;
        if ($table === null) {
            return null;
        }

        $row = DB::table($table)->where('id', $targetId)->first();
        if ($row === null) {
            return null;
        }

        $values = (array) $row;
        $summary = $values['title'] ?? $values['name'] ?? null;

        return is_string($summary) ? $summary : null;
    }

    private function error(int $httpStatus, int $code, string $message, mixed $data = null): JsonResponse
    {
        return response()->json([
            'code' => $code,
            'message' => $message,
            'data' => $data,
        ], $httpStatus);
    }

    private function asBool(mixed $value): bool
    {
        if (is_bool($value)) {
            return $value;
        }

        if (is_string($value)) {
            return in_array(strtolower($value), ['1', 't', 'true', 'yes', 'on'], true);
        }

        return (bool) $value;
    }
}
