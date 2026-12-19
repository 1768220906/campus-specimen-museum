<?php

namespace App\Http\Controllers\Admin;

use App\Models\Notification;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class NotificationController
{
    /** @var array<string, string> */
    private const TYPE_LABELS = [
        'borrowing_submitted' => '借用申请已提交',
        'borrowing_approved' => '借用审核通过',
        'borrowing_rejected' => '借用审核未通过',
        'borrowing_returned' => '借用已归还',
        'reservation_confirmed' => '预约确认',
        'reservation_cancelled' => '预约取消',
        'reservation_upcoming' => '预约即将开始',
        'activity_registered' => '活动报名成功',
        'activity_cancelled' => '活动取消',
        'activity_reminder' => '活动提醒',
        'system_notice' => '系统通知',
    ];

    /** @var array<string, class-string> */
    private const BUSINESS_MODELS = [
        'specimen_borrowing' => \App\Models\SpecimenBorrowing::class,
        'reservation' => \App\Models\Reservation::class,
        'activity_registration' => \App\Models\ActivityRegistration::class,
        'activity' => \App\Models\Activity::class,
        'announcement' => \App\Models\Announcement::class,
        'science_article' => \App\Models\ScienceArticle::class,
        'specimen' => \App\Models\Specimen::class,
    ];

    /**
     * A-NOT-01 后台通知列表
     */
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'user_id' => ['nullable', 'integer', 'min:1'],
            'notification_type' => ['nullable', Rule::in(array_keys(self::TYPE_LABELS))],
            'business_type' => ['nullable', 'string', 'max:64'],
            'read_status' => ['nullable', Rule::in(['unread', 'read', 'all'])],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date'],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $dateFrom = isset($validated['date_from'])
            ? Carbon::parse($validated['date_from'])->startOfDay()
            : null;
        $dateTo = isset($validated['date_to'])
            ? Carbon::parse($validated['date_to'])->endOfDay()
            : null;

        if ($dateFrom !== null && $dateTo !== null && $dateFrom->gt($dateTo)) {
            return $this->error($request, 422, 42201, '日期范围不合法');
        }

        $page = (int) ($validated['page'] ?? 1);
        $pageSize = (int) ($validated['page_size'] ?? 20);

        $query = Notification::query();

        if (! empty($validated['user_id'])) {
            $query->where('user_id', (int) $validated['user_id']);
        }

        if (! empty($validated['notification_type'])) {
            $query->where('notification_type', $validated['notification_type']);
        }

        if (! empty($validated['business_type'])) {
            $query->where('business_type', $validated['business_type']);
        }

        $readStatus = $validated['read_status'] ?? 'all';
        if ($readStatus === 'unread') {
            $query->whereNull('read_at');
        } elseif ($readStatus === 'read') {
            $query->whereNotNull('read_at');
        }

        if ($dateFrom !== null) {
            $query->where('created_at', '>=', $dateFrom);
        }

        if ($dateTo !== null) {
            $query->where('created_at', '<=', $dateTo);
        }

        $total = (clone $query)->count();
        $notifications = $query
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->forPage($page, $pageSize)
            ->get();

        $items = $notifications->map(fn (Notification $notification): array => [
            'id' => (int) $notification->id,
            'user_id' => (int) $notification->user_id,
            'notification_type' => $notification->notification_type,
            'business_type' => $notification->business_type,
            'business_id' => $notification->business_id !== null ? (int) $notification->business_id : null,
            'title' => $notification->title,
            'read_at' => $notification->read_at?->toIso8601String(),
            'created_at' => $notification->created_at?->toIso8601String(),
        ])->values()->all();

        return $this->ok($request, [
            'items' => $items,
            'pagination' => [
                'page' => $page,
                'page_size' => $pageSize,
                'total' => $total,
                'total_pages' => (int) ceil($total / $pageSize),
                'has_more' => ($page * $pageSize) < $total,
            ],
        ]);
    }

    /**
     * A-NOT-02 后台通知详情
     */
    public function show(Request $request, int $id): JsonResponse
    {
        $request->validate([
            'id' => ['required', 'integer', 'min:1'],
        ]);

        $notification = Notification::query()->find($id);

        if (! $notification instanceof Notification) {
            return $this->error($request, 404, 40401, '通知不存在');
        }

        return $this->ok($request, [
            'id' => (int) $notification->id,
            'user_id' => (int) $notification->user_id,
            'notification_type' => $notification->notification_type,
            'title' => $notification->title,
            'content' => $notification->content,
            'business_type' => $notification->business_type,
            'business_id' => $notification->business_id !== null ? (int) $notification->business_id : null,
            'target_exists' => $this->targetExists($notification),
            'read_at' => $notification->read_at?->toIso8601String(),
            'created_at' => $notification->created_at?->toIso8601String(),
        ]);
    }

    /**
     * A-NOT-03 通知统计查询
     */
    public function stats(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date'],
        ]);

        $hasFrom = isset($validated['date_from']);
        $hasTo = isset($validated['date_to']);

        if (! $hasFrom && ! $hasTo) {
            $dateFrom = now()->subDays(29)->startOfDay();
            $dateTo = now()->endOfDay();
        } else {
            $dateTo = $hasTo
                ? Carbon::parse($validated['date_to'])->endOfDay()
                : now()->endOfDay();
            $dateFrom = $hasFrom
                ? Carbon::parse($validated['date_from'])->startOfDay()
                : $dateTo->copy()->subDays(29)->startOfDay();
        }

        if ($dateFrom->gt($dateTo)) {
            return $this->error($request, 422, 42201, '日期范围不合法');
        }

        $baseQuery = Notification::query()
            ->where('created_at', '>=', $dateFrom)
            ->where('created_at', '<=', $dateTo);

        $total = (clone $baseQuery)->count();
        $read = (clone $baseQuery)->whereNotNull('read_at')->count();
        $unread = (clone $baseQuery)->whereNull('read_at')->count();

        $byType = (clone $baseQuery)
            ->selectRaw('notification_type, COUNT(*) as aggregate_count')
            ->groupBy('notification_type')
            ->orderByDesc('aggregate_count')
            ->get()
            ->map(fn (Notification $row): array => [
                'notification_type' => $row->notification_type,
                'count' => (int) $row->getAttribute('aggregate_count'),
            ])
            ->values()
            ->all();

        return $this->ok($request, [
            'total' => $total,
            'read' => $read,
            'unread' => $unread,
            'by_type' => $byType,
        ]);
    }

    private function targetExists(Notification $notification): bool
    {
        $businessType = $notification->business_type;
        $businessId = $notification->business_id;

        if ($businessType === null || $businessId === null) {
            return false;
        }

        $modelClass = self::BUSINESS_MODELS[$businessType] ?? null;

        if ($modelClass === null || ! class_exists($modelClass)) {
            return false;
        }

        return $modelClass::query()->whereKey((int) $businessId)->exists();
    }

    private function ok(Request $request, mixed $data, string $message = '获取成功'): JsonResponse
    {
        return response()->json([
            'code' => 200,
            'message' => $message,
            'data' => $data,
            'request_id' => $request->attributes->get('request_id'),
        ]);
    }

    private function error(Request $request, int $status, int $code, string $message): JsonResponse
    {
        return response()->json([
            'code' => $code,
            'message' => $message,
            'data' => null,
            'request_id' => $request->attributes->get('request_id'),
        ], $status);
    }
}
