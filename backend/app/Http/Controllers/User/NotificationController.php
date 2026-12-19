<?php

namespace App\Http\Controllers\User;

use App\Models\Notification;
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
     * U-NOT-01 我的通知列表
     */
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'read_status' => ['nullable', Rule::in(['unread', 'read', 'all'])],
            'notification_type' => ['nullable', Rule::in(array_keys(self::TYPE_LABELS))],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $userId = (int) $request->user('mini_user')->id;
        $readStatus = $validated['read_status'] ?? 'all';
        $page = (int) ($validated['page'] ?? 1);
        $pageSize = (int) ($validated['page_size'] ?? 20);

        $query = Notification::query()->where('user_id', $userId);

        if ($readStatus === 'unread') {
            $query->whereNull('read_at');
        } elseif ($readStatus === 'read') {
            $query->whereNotNull('read_at');
        }

        if (! empty($validated['notification_type'])) {
            $query->where('notification_type', $validated['notification_type']);
        }

        $total = (clone $query)->count();
        $notifications = $query
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->forPage($page, $pageSize)
            ->get();

        $unreadCount = Notification::query()
            ->where('user_id', $userId)
            ->whereNull('read_at')
            ->count();

        $items = $notifications->map(fn (Notification $notification): array => [
            'id' => (int) $notification->id,
            'notification_type' => $notification->notification_type,
            'notification_type_label' => self::TYPE_LABELS[$notification->notification_type] ?? $notification->notification_type,
            'title' => $notification->title,
            'content' => $notification->content,
            'business_type' => $notification->business_type,
            'business_id' => $notification->business_id !== null ? (int) $notification->business_id : null,
            'read_at' => $notification->read_at?->toIso8601String(),
            'is_read' => $notification->read_at !== null,
            'created_at' => $notification->created_at?->toIso8601String(),
        ])->values()->all();

        return $this->ok($request, [
            'items' => $items,
            'unread_count' => $unreadCount,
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
     * U-NOT-02 通知详情
     */
    public function show(Request $request, int $id): JsonResponse
    {
        $request->validate([
            'id' => ['required', 'integer', 'min:1'],
        ]);

        $userId = (int) $request->user('mini_user')->id;
        $notification = Notification::query()->find($id);

        if (! $notification instanceof Notification) {
            return $this->error($request, 404, 40401, '通知不存在');
        }

        if ((int) $notification->user_id !== $userId) {
            return $this->error($request, 403, 40302, '无权查看该通知');
        }

        return $this->ok($request, [
            'id' => (int) $notification->id,
            'notification_type' => $notification->notification_type,
            'notification_type_label' => self::TYPE_LABELS[$notification->notification_type] ?? $notification->notification_type,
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
     * U-NOT-03 标记单条通知已读
     */
    public function markRead(Request $request, int $id): JsonResponse
    {
        $request->validate([
            'id' => ['required', 'integer', 'min:1'],
        ]);

        $userId = (int) $request->user('mini_user')->id;
        $notification = Notification::query()->find($id);

        if (! $notification instanceof Notification) {
            return $this->error($request, 404, 40401, '通知不存在');
        }

        if ((int) $notification->user_id !== $userId) {
            return $this->error($request, 403, 40302, '无权操作该通知');
        }

        if ($notification->read_at === null) {
            $notification->read_at = now();
            $notification->save();
        }

        return $this->ok($request, [
            'id' => (int) $notification->id,
            'read_at' => $notification->read_at?->toIso8601String(),
            'is_read' => true,
        ]);
    }

    /**
     * U-NOT-04 全部标记已读
     */
    public function markAllRead(Request $request): JsonResponse
    {
        $userId = (int) $request->user('mini_user')->id;

        $updatedCount = Notification::query()
            ->where('user_id', $userId)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return $this->ok($request, [
            'updated_count' => $updatedCount,
            'unread_count' => 0,
        ]);
    }

    /**
     * U-NOT-05 未读通知数量
     */
    public function unreadCount(Request $request): JsonResponse
    {
        $userId = (int) $request->user('mini_user')->id;

        $unreadCount = Notification::query()
            ->where('user_id', $userId)
            ->whereNull('read_at')
            ->count();

        return $this->ok($request, [
            'unread_count' => $unreadCount,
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
