<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Services\OperationLogService;
use App\Support\HtmlSanitizer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AnnouncementController extends Controller
{
    /** @var list<string> */
    private const CATEGORIES = [
        'open_notice',
        'visit_notice',
        'activity_notice',
        'closure_notice',
        'other_notice',
    ];

    /** @var list<string> */
    private const STATUSES = ['draft', 'published', 'withdrawn'];

    public function __construct(private readonly OperationLogService $operationLogs)
    {
    }

    /**
     * A-ANN-01 公告列表
     */
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'category' => ['nullable', 'string', Rule::in(self::CATEGORIES)],
            'status' => ['nullable', 'string', Rule::in(self::STATUSES)],
            'keyword' => ['nullable', 'string', 'max:200'],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $page = (int) ($data['page'] ?? 1);
        $pageSize = (int) ($data['page_size'] ?? 20);

        $query = DB::table('announcements')->whereNull('deleted_at');

        if (($data['category'] ?? null) !== null && $data['category'] !== '') {
            $query->where('category', $data['category']);
        }

        if (($data['status'] ?? null) !== null && $data['status'] !== '') {
            $query->where('status', $data['status']);
        }

        if (($data['keyword'] ?? null) !== null && trim($data['keyword']) !== '') {
            $keyword = trim($data['keyword']);
            $query->where(function ($q) use ($keyword) {
                $q->where('title', 'like', '%'.$keyword.'%')
                    ->orWhere('publisher', 'like', '%'.$keyword.'%')
                    ->orWhere('content', 'like', '%'.$keyword.'%');
            });
        }

        $total = (clone $query)->count();

        $rows = $query
            ->orderByDesc('id')
            ->forPage($page, $pageSize)
            ->get();

        $items = [];
        foreach ($rows as $row) {
            $items[] = [
                'id' => (int) $row->id,
                'title' => $row->title,
                'category' => $row->category,
                'publisher' => $row->publisher,
                'is_pinned' => $this->asBool($row->is_pinned),
                'view_count' => (int) $row->view_count,
                'status' => $row->status,
                'published_at' => $this->formatDateTime($row->published_at),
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
     * A-ANN-02 公告详情
     */
    public function show(Request $request, int $id): JsonResponse
    {
        $announcement = DB::table('announcements')
            ->where('id', $id)
            ->whereNull('deleted_at')
            ->first();

        if ($announcement === null) {
            return $this->error(404, 40401, '公告不存在');
        }

        return response()->json([
            'code' => 200,
            'message' => '获取成功',
            'data' => [
                'id' => (int) $announcement->id,
                'title' => $announcement->title,
                'category' => $announcement->category,
                'content' => $announcement->content,
                'publisher' => $announcement->publisher,
                'is_pinned' => $this->asBool($announcement->is_pinned),
                'status' => $announcement->status,
                'published_at' => $this->formatDateTime($announcement->published_at),
                'view_count' => (int) $announcement->view_count,
                'created_at' => $this->formatDateTime($announcement->created_at),
                'updated_at' => $this->formatDateTime($announcement->updated_at),
                'deleted_at' => $this->formatDateTime($announcement->deleted_at),
            ],
        ]);
    }

    /**
     * A-ANN-03 新增公告
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:200', 'not_regex:/^\s*$/u'],
            'category' => ['required', 'string', Rule::in(self::CATEGORIES)],
            'content' => ['required', 'string'],
            'publisher' => ['required', 'string', 'max:150', 'not_regex:/^\s*$/u'],
            'is_pinned' => ['sometimes', 'boolean'],
            'status' => ['sometimes', 'required', 'string', Rule::in(self::STATUSES)],
            'published_at' => ['nullable', 'date'],
        ]);

        $admin = $request->user();
        $status = $data['status'] ?? 'draft';
        $isPinned = array_key_exists('is_pinned', $data)
            ? $this->asBool($data['is_pinned'])
            : false;
        $content = HtmlSanitizer::sanitize((string) $data['content']);

        $publishedAt = null;
        if ($status === 'published') {
            $publishedAt = ! empty($data['published_at'])
                ? Carbon::parse($data['published_at'])
                : now();
        } elseif (! empty($data['published_at'])) {
            $publishedAt = Carbon::parse($data['published_at']);
        }

        $result = DB::transaction(function () use ($request, $data, $admin, $status, $isPinned, $content, $publishedAt) {
            $now = now();
            $id = (int) DB::table('announcements')->insertGetId([
                'title' => $data['title'],
                'category' => $data['category'],
                'content' => $content,
                'publisher' => $data['publisher'],
                'is_pinned' => $isPinned,
                'status' => $status,
                'published_at' => $publishedAt,
                'view_count' => 0,
                'created_at' => $now,
                'updated_at' => $now,
                'deleted_at' => null,
            ]);

            if ($admin !== null) {
                $this->operationLogs->recordBusinessOperation(
                    admin: $admin,
                    module: 'announcement',
                    action: 'create',
                    summary: '新增公告：'.$data['title'],
                    targetType: 'announcement',
                    targetId: $id,
                    detail: [
                        'title' => $data['title'],
                        'category' => $data['category'],
                        'status' => $status,
                        'is_pinned' => $isPinned,
                    ],
                    request: $request,
                );
            }

            return [
                'id' => $id,
                'title' => $data['title'],
                'status' => $status,
                'published_at' => $publishedAt,
            ];
        });

        return response()->json([
            'code' => 200,
            'message' => '获取成功',
            'data' => [
                'id' => $result['id'],
                'title' => $result['title'],
                'status' => $result['status'],
                'published_at' => $result['published_at'] !== null
                    ? Carbon::parse($result['published_at'])->toIso8601String()
                    : null,
            ],
        ]);
    }

    /**
     * A-ANN-04 修改公告内容
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $announcement = DB::table('announcements')
            ->where('id', $id)
            ->whereNull('deleted_at')
            ->first();

        if ($announcement === null) {
            return $this->error(404, 40401, '公告不存在');
        }

        $data = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:200', 'not_regex:/^\s*$/u'],
            'category' => ['sometimes', 'required', 'string', Rule::in(self::CATEGORIES)],
            'content' => ['sometimes', 'required', 'string'],
            'publisher' => ['sometimes', 'required', 'string', 'max:150', 'not_regex:/^\s*$/u'],
            'is_pinned' => ['sometimes', 'required', 'boolean'],
            'status' => ['prohibited'],
            'published_at' => ['prohibited'],
        ]);

        $allowedKeys = ['title', 'category', 'content', 'publisher', 'is_pinned'];
        if (array_intersect($allowedKeys, array_keys($data)) === []) {
            throw ValidationException::withMessages([
                'title' => ['至少提交一项可修改字段'],
            ]);
        }

        $updates = ['updated_at' => now()];

        if (array_key_exists('title', $data)) {
            $updates['title'] = $data['title'];
        }
        if (array_key_exists('category', $data)) {
            $updates['category'] = $data['category'];
        }
        if (array_key_exists('content', $data)) {
            $updates['content'] = HtmlSanitizer::sanitize((string) $data['content']);
        }
        if (array_key_exists('publisher', $data)) {
            $updates['publisher'] = $data['publisher'];
        }
        if (array_key_exists('is_pinned', $data)) {
            $updates['is_pinned'] = $this->asBool($data['is_pinned']);
        }

        $admin = $request->user();

        $updated = DB::transaction(function () use ($request, $id, $data, $updates, $admin) {
            DB::table('announcements')
                ->where('id', $id)
                ->whereNull('deleted_at')
                ->update($updates);

            if ($admin !== null) {
                $this->operationLogs->recordBusinessOperation(
                    admin: $admin,
                    module: 'announcement',
                    action: 'update',
                    summary: '修改公告：'.($data['title'] ?? ('#'.$id)),
                    targetType: 'announcement',
                    targetId: $id,
                    detail: array_diff_key($data, ['content' => true]),
                    request: $request,
                );
            }

            return DB::table('announcements')->where('id', $id)->first();
        });

        if ($updated === null) {
            return $this->error(404, 40401, '公告不存在');
        }

        return response()->json([
            'code' => 200,
            'message' => '获取成功',
            'data' => [
                'id' => $id,
                'title' => $updated->title,
                'is_pinned' => $this->asBool($updated->is_pinned),
                'updated' => true,
            ],
        ]);
    }

    /**
     * A-ANN-05 公告发布、撤回或保存草稿
     */
    public function updateStatus(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'status' => ['required', 'string', Rule::in(self::STATUSES)],
            'published_at' => ['nullable', 'date'],
        ]);

        $announcement = DB::table('announcements')
            ->where('id', $id)
            ->whereNull('deleted_at')
            ->first();

        if ($announcement === null) {
            return $this->error(404, 40401, '公告不存在');
        }

        $fromStatus = (string) $announcement->status;
        $toStatus = (string) $data['status'];

        if (! $this->isTransitionAllowed($fromStatus, $toStatus)) {
            return $this->error(409, 40901, '当前状态不允许执行该操作');
        }

        $publishedAt = $announcement->published_at;
        if ($toStatus === 'published') {
            if (! empty($data['published_at'])) {
                $publishedAt = Carbon::parse($data['published_at']);
            } elseif ($publishedAt === null) {
                $publishedAt = now();
            }
        }
        // Withdrawing (and saving draft) preserves the original published_at.

        $admin = $request->user();

        $updated = DB::transaction(function () use ($request, $id, $fromStatus, $toStatus, $publishedAt, $admin) {
            DB::table('announcements')
                ->where('id', $id)
                ->whereNull('deleted_at')
                ->update([
                    'status' => $toStatus,
                    'published_at' => $publishedAt,
                    'updated_at' => now(),
                ]);

            if ($admin !== null) {
                $this->operationLogs->recordBusinessOperation(
                    admin: $admin,
                    module: 'announcement',
                    action: 'status',
                    summary: '修改公告状态：'.$fromStatus.' -> '.$toStatus,
                    targetType: 'announcement',
                    targetId: $id,
                    detail: [
                        'from_status' => $fromStatus,
                        'to_status' => $toStatus,
                    ],
                    request: $request,
                );
            }

            return DB::table('announcements')->where('id', $id)->first();
        });

        if ($updated === null) {
            return $this->error(404, 40401, '公告不存在');
        }

        return response()->json([
            'code' => 200,
            'message' => '获取成功',
            'data' => [
                'id' => $id,
                'status' => $updated->status,
                'published_at' => $this->formatDateTime($updated->published_at),
            ],
        ]);
    }

    /**
     * A-ANN-06 删除公告
     */
    public function destroy(Request $request, int $id): JsonResponse
    {
        $announcement = DB::table('announcements')->where('id', $id)->first();

        if ($announcement === null) {
            return $this->error(404, 40401, '公告不存在');
        }

        // Idempotent: already soft-deleted returns success without another write/log.
        if ($announcement->deleted_at !== null) {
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

        DB::transaction(function () use ($request, $id, $announcement, $admin) {
            $now = now();
            DB::table('announcements')
                ->where('id', $id)
                ->whereNull('deleted_at')
                ->update([
                    'deleted_at' => $now,
                    'updated_at' => $now,
                ]);

            if ($admin !== null) {
                $this->operationLogs->recordBusinessOperation(
                    admin: $admin,
                    module: 'announcement',
                    action: 'delete',
                    summary: '删除公告：'.$announcement->title,
                    targetType: 'announcement',
                    targetId: $id,
                    detail: [
                        'title' => $announcement->title,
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

    private function isTransitionAllowed(string $from, string $to): bool
    {
        if ($from === $to) {
            return true;
        }

        return match ($from) {
            'draft' => $to === 'published',
            'published' => $to === 'withdrawn',
            'withdrawn' => in_array($to, ['published', 'draft'], true),
            default => false,
        };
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

    private function formatDateTime(mixed $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        return Carbon::parse($value)->toIso8601String();
    }
}
