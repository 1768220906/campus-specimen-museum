<?php

namespace App\Http\Controllers\User;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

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

    /** @var array<string, string> */
    private const CATEGORY_LABELS = [
        'open_notice' => '开放公告',
        'visit_notice' => '参观公告',
        'activity_notice' => '活动公告',
        'closure_notice' => '闭馆通知',
        'other_notice' => '其他公告',
    ];

    /**
     * U-ANN-01 公告列表
     */
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'category' => ['nullable', 'string', Rule::in(self::CATEGORIES)],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1', 'max:100'],
        ], [
            'category.in' => '公告分类不合法',
        ]);

        $page = (int) ($data['page'] ?? 1);
        $pageSize = (int) ($data['page_size'] ?? 20);
        $category = $data['category'] ?? null;

        $query = DB::table('announcements')
            ->where('status', 'published')
            ->whereNull('deleted_at');

        if ($category !== null && $category !== '') {
            $query->where('category', $category);
        }

        $total = (clone $query)->count();

        $rows = $query
            ->orderByDesc('is_pinned')
            ->orderByDesc('published_at')
            ->orderByDesc('id')
            ->forPage($page, $pageSize)
            ->get();

        $items = [];
        foreach ($rows as $row) {
            $items[] = [
                'id' => (int) $row->id,
                'title' => $row->title,
                'category' => $row->category,
                'category_label' => self::CATEGORY_LABELS[$row->category] ?? $row->category,
                'publisher' => $row->publisher,
                'is_pinned' => $this->asBool($row->is_pinned),
                'published_at' => $this->formatDateTime($row->published_at),
                'view_count' => (int) $row->view_count,
                'excerpt' => $this->makeExcerpt($row->content),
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
     * U-ANN-02 公告详情与累计浏览量
     */
    public function show(Request $request, int $id): JsonResponse
    {
        $announcement = DB::table('announcements')
            ->where('id', $id)
            ->where('status', 'published')
            ->whereNull('deleted_at')
            ->first();

        if ($announcement === null) {
            return response()->json([
                'code' => 40401,
                'message' => '公告不存在或已撤回',
                'data' => null,
            ], 404);
        }

        // Every successful view increments view_count atomically (no 30-minute dedup).
        DB::table('announcements')
            ->where('id', $id)
            ->where('status', 'published')
            ->whereNull('deleted_at')
            ->increment('view_count');

        $announcement = DB::table('announcements')
            ->where('id', $id)
            ->where('status', 'published')
            ->whereNull('deleted_at')
            ->first();

        if ($announcement === null) {
            return response()->json([
                'code' => 40401,
                'message' => '公告不存在或已撤回',
                'data' => null,
            ], 404);
        }

        return response()->json([
            'code' => 200,
            'message' => '获取成功',
            'data' => [
                'id' => (int) $announcement->id,
                'title' => $announcement->title,
                'category' => $announcement->category,
                'category_label' => self::CATEGORY_LABELS[$announcement->category] ?? $announcement->category,
                'publisher' => $announcement->publisher,
                'is_pinned' => $this->asBool($announcement->is_pinned),
                'published_at' => $this->formatDateTime($announcement->published_at),
                'content' => $announcement->content,
                'view_count' => (int) $announcement->view_count,
            ],
        ]);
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

    private function makeExcerpt(?string $content): string
    {
        $plain = html_entity_decode(strip_tags((string) $content), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $plain = trim(preg_replace('/\s+/u', ' ', $plain) ?? '');

        return mb_substr($plain, 0, 100);
    }
}
