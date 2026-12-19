<?php

namespace App\Services;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Models\Activity;
use App\Models\ActivityRegistration;
use App\Models\AdminUser;
use App\Models\User;
use App\Support\HtmlSanitizer;
use DateTimeInterface;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\QueryException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Throwable;

/**
 * Science activity and registration business logic for U-ACT-01..06 and A-ACT-01..11.
 */
class ActivityService
{
    /** @var list<string> */
    private const CATEGORIES = [
        'specimen_making',
        'lecture',
        'campus_tour',
        'other',
    ];

    /** @var array<string, string> */
    private const CATEGORY_LABELS = [
        'specimen_making' => '标本制作',
        'lecture' => '讲座',
        'campus_tour' => '校园参观',
        'other' => '其他',
    ];

    /** @var list<string> */
    private const DISPLAY_STATUSES = [
        'not_started',
        'registration_open',
        'registration_closed',
        'ongoing',
        'ended',
    ];

    /** @var array<string, string> */
    private const DISPLAY_STATUS_LABELS = [
        'not_started' => '未开始',
        'registration_open' => '报名中',
        'registration_closed' => '已截止',
        'ongoing' => '进行中',
        'ended' => '已结束',
    ];

    /** @var list<string> */
    private const PUBLISH_STATUSES = [
        'draft',
        'published',
        'offline',
    ];

    /** @var list<string> */
    private const REGISTRATION_STATUSES = [
        'pending_review',
        'approved',
        'rejected',
        'cancelled',
        'attended',
        'no_show',
    ];

    /** @var array<string, string> */
    private const REGISTRATION_STATUS_LABELS = [
        'pending_review' => '待审核',
        'approved' => '已通过',
        'rejected' => '已拒绝',
        'cancelled' => '已取消',
        'attended' => '已参加',
        'no_show' => '已爽约',
    ];

    /** @var list<string> */
    private const OCCUPIED_STATUSES = [
        'pending_review',
        'approved',
        'attended',
        'no_show',
    ];

    /** @var list<string> */
    private const UPDATABLE_FIELDS = [
        'title',
        'category',
        'cover_image_path',
        'intro',
        'notice',
        'start_at',
        'end_at',
        'location',
        'registration_start_at',
        'registration_end_at',
        'capacity',
        'requires_review',
        'speaker',
    ];

    public function __construct(
        private readonly OperationLogService $operationLogService,
        private readonly NotificationService $notificationService,
    ) {}

    /**
     * U-ACT-01: Paginated published activity list.
     */
    public function listPublishedActivities(array $filters = []): LengthAwarePaginator
    {
        $category = isset($filters['category']) ? trim((string) $filters['category']) : '';
        if ($category !== '' && ! in_array($category, self::CATEGORIES, true)) {
            throw $this->validationError('category', '不支持的活动分类', 'in');
        }

        $displayStatus = isset($filters['display_status']) ? trim((string) $filters['display_status']) : '';
        if ($displayStatus !== '' && ! in_array($displayStatus, self::DISPLAY_STATUSES, true)) {
            throw $this->validationError('display_status', '不支持的活动展示状态', 'in');
        }

        $keyword = isset($filters['keyword']) ? trim((string) $filters['keyword']) : '';
        if (mb_strlen($keyword) > 100) {
            throw $this->validationError('keyword', '关键词长度不能超过100', 'max');
        }

        $now = now();
        $query = Activity::query()
            ->where('publish_status', 'published')
            ->withCount([
                'registrations as occupied_count' => function (Builder $builder): void {
                    $builder->whereIn('status', self::OCCUPIED_STATUSES);
                },
            ]);

        if ($category !== '') {
            $query->where('category', $category);
        }

        if ($keyword !== '') {
            $query->where(function (Builder $builder) use ($keyword): void {
                $builder->where('title', 'like', "%{$keyword}%")
                    ->orWhere('location', 'like', "%{$keyword}%")
                    ->orWhere('speaker', 'like', "%{$keyword}%");
            });
        }

        if ($displayStatus !== '') {
            $this->applyDisplayStatusFilter($query, $displayStatus, $now);
        }

        $page = max(1, (int) ($filters['page'] ?? 1));
        $pageSize = min(100, max(1, (int) ($filters['page_size'] ?? 20)));

        $paginator = $query
            ->orderBy('start_at')
            ->orderBy('id')
            ->paginate($pageSize, ['*'], 'page', $page);

        $paginator->getCollection()->transform(
            fn (Activity $activity): array => $this->formatPublicActivityItem($activity, $now),
        );

        return $paginator;
    }

    /**
     * Alias for U-ACT-01.
     */
    public function listPublished(array $filters = []): LengthAwarePaginator
    {
        return $this->listPublishedActivities($filters);
    }

    /**
     * U-ACT-02: Published activity detail, optionally with current user's registration state.
     */
    public function getPublishedActivity(int $id, ?User $user = null): array
    {
        $activity = Activity::query()
            ->whereKey($id)
            ->where('publish_status', 'published')
            ->withCount([
                'registrations as occupied_count' => function (Builder $builder): void {
                    $builder->whereIn('status', self::OCCUPIED_STATUSES);
                },
            ])
            ->first();

        if (! $activity instanceof Activity) {
            throw $this->error(40401, '活动不存在或未发布');
        }

        $myRegistration = null;
        if ($user !== null) {
            $registration = ActivityRegistration::query()
                ->where('activity_id', (int) $activity->id)
                ->where('user_id', (int) $user->id)
                ->first();

            if ($registration instanceof ActivityRegistration) {
                $status = (string) $registration->status;
                $myRegistration = [
                    'id' => (int) $registration->id,
                    'status' => $status,
                    'status_label' => self::REGISTRATION_STATUS_LABELS[$status] ?? $status,
                ];
            }
        }

        return $this->formatPublicActivityDetail($activity, $myRegistration);
    }

    /**
     * Alias for U-ACT-02.
     */
    public function getPublishedActivityDetail(int $id, ?User $user = null): array
    {
        return $this->getPublishedActivity($id, $user);
    }

    /**
     * U-ACT-03: Submit an activity registration, occupying a quota atomically.
     */
    public function register(User $user, int $activityId, array $data = []): ActivityRegistration
    {
        return DB::transaction(function () use ($user, $activityId): ActivityRegistration {
            $activity = Activity::query()
                ->whereKey($activityId)
                ->lockForUpdate()
                ->first();

            if (! $activity instanceof Activity || $activity->publish_status !== 'published') {
                throw $this->error(40401, '活动不存在或未发布');
            }

            $now = now();

            if (
                $now->lt($activity->registration_start_at)
                || $now->gt($activity->registration_end_at)
                || $now->gte($activity->start_at)
            ) {
                throw $this->error(42204, '当前不在活动报名时间内');
            }

            $duplicate = ActivityRegistration::query()
                ->where('activity_id', (int) $activity->id)
                ->where('user_id', (int) $user->id)
                ->exists();

            if ($duplicate) {
                throw $this->error(40905, '请勿重复报名该活动');
            }

            $occupied = $this->occupiedCount((int) $activity->id);
            $capacity = (int) $activity->capacity;

            if ($occupied >= $capacity) {
                throw $this->error(40904, '活动名额已满');
            }

            $status = (bool) $activity->requires_review ? 'pending_review' : 'approved';

            try {
                $registration = ActivityRegistration::query()->create([
                    'activity_id' => (int) $activity->id,
                    'user_id' => (int) $user->id,
                    'status' => $status,
                    'registered_at' => $now,
                    'reviewed_by' => null,
                    'reviewed_at' => null,
                    'review_note' => null,
                    'cancelled_by_type' => null,
                    'cancelled_by_admin_id' => null,
                    'cancelled_at' => null,
                    'cancel_reason' => null,
                    'attendance_recorded_by' => null,
                    'attendance_recorded_at' => null,
                    'attendance_note' => null,
                ]);
            } catch (QueryException $exception) {
                if ($this->isUniqueViolation($exception)) {
                    throw $this->error(40905, '请勿重复报名该活动');
                }

                throw $exception;
            }

            $newOccupied = $occupied + 1;

            return $this->enrichRegistration($registration, [
                'occupied_count' => $newOccupied,
                'remaining_count' => max(0, $capacity - $newOccupied),
                'quota_released' => false,
            ]);
        });
    }

    /**
     * U-ACT-04: Current user's activity registrations.
     */
    public function listMyRegistrations(User $user, array $filters = []): LengthAwarePaginator
    {
        $statuses = $this->normalizeRegistrationStatusFilter($filters['status'] ?? null);

        $sortOrder = strtolower(trim((string) ($filters['sort_order'] ?? 'desc')));
        if ($sortOrder === '') {
            $sortOrder = 'desc';
        }
        if (! in_array($sortOrder, ['asc', 'desc'], true)) {
            throw $this->validationError('sort_order', '不支持的排序方向', 'in');
        }

        $page = max(1, (int) ($filters['page'] ?? 1));
        $pageSize = min(100, max(1, (int) ($filters['page_size'] ?? 20)));

        $query = ActivityRegistration::query()
            ->where('user_id', (int) $user->id)
            ->with([
                'activity' => fn ($relation) => $relation->withTrashed(),
            ]);

        if ($statuses !== []) {
            $query->whereIn('status', $statuses);
        }

        $paginator = $query
            ->orderBy('registered_at', $sortOrder)
            ->orderBy('id', $sortOrder)
            ->paginate($pageSize, ['*'], 'page', $page);

        $paginator->getCollection()->transform(
            fn (ActivityRegistration $registration): array => $this->formatMyRegistrationItem($registration),
        );

        return $paginator;
    }

    /**
     * Alias for U-ACT-04.
     */
    public function listMyActivityRegistrations(User $user, array $filters = []): LengthAwarePaginator
    {
        return $this->listMyRegistrations($user, $filters);
    }

    /**
     * U-ACT-05: Current user's single activity registration detail.
     */
    public function getMyRegistration(User $user, int $registrationId): array
    {
        $registration = ActivityRegistration::query()
            ->whereKey($registrationId)
            ->with([
                'activity' => fn ($relation) => $relation->withTrashed(),
                'reviewer',
                'cancelledByAdmin',
            ])
            ->first();

        if (! $registration instanceof ActivityRegistration) {
            throw $this->error(40401, '报名记录不存在');
        }

        if ((int) $registration->user_id !== (int) $user->id) {
            throw $this->error(40302, '无权查看该报名记录');
        }

        return $this->formatMyRegistrationDetail($registration);
    }

    /**
     * Alias for U-ACT-05.
     */
    public function getMyActivityRegistration(User $user, int $registrationId): array
    {
        return $this->getMyRegistration($user, $registrationId);
    }

    /**
     * U-ACT-06: User cancels own registration before the registration deadline and activity start.
     */
    public function cancelByUser(User $user, int $registrationId, ?string $reason = null): ActivityRegistration
    {
        $lookup = $this->findRegistrationOrFail($registrationId);

        if ((int) $lookup->user_id !== (int) $user->id) {
            throw $this->error(40302, '无权操作该报名记录');
        }

        $trimmedReason = $reason !== null ? trim($reason) : '';
        if (mb_strlen($trimmedReason) > 500) {
            throw $this->validationError('cancel_reason', '取消原因长度不能超过500', 'max');
        }

        return DB::transaction(function () use ($user, $registrationId, $lookup, $trimmedReason): ActivityRegistration {
            $activity = Activity::withTrashed()
                ->whereKey((int) $lookup->activity_id)
                ->lockForUpdate()
                ->first();

            if (! $activity instanceof Activity) {
                throw $this->error(40401, '活动不存在');
            }

            $registration = ActivityRegistration::query()
                ->whereKey($registrationId)
                ->lockForUpdate()
                ->first();

            if (! $registration instanceof ActivityRegistration) {
                throw $this->error(40401, '报名记录不存在');
            }

            if ((int) $registration->user_id !== (int) $user->id) {
                throw $this->error(40302, '无权操作该报名记录');
            }

            if ($registration->status === 'cancelled') {
                return $this->enrichRegistration($registration, [
                    'occupied_count' => $this->occupiedCount((int) $activity->id),
                    'remaining_count' => max(0, (int) $activity->capacity - $this->occupiedCount((int) $activity->id)),
                    'quota_released' => true,
                ]);
            }

            if (! in_array($registration->status, ['pending_review', 'approved'], true)) {
                throw $this->error(40901, '当前状态或时间不允许取消');
            }

            $now = now();
            if (! $now->lt($activity->registration_end_at) || ! $now->lt($activity->start_at)) {
                throw $this->error(40901, '当前状态或时间不允许取消');
            }

            $registration->status = 'cancelled';
            $registration->cancelled_by_type = 'user';
            $registration->cancelled_by_admin_id = null;
            $registration->cancelled_at = $now;
            $registration->cancel_reason = $trimmedReason !== '' ? $trimmedReason : null;
            $registration->save();

            $occupied = $this->occupiedCount((int) $activity->id);

            return $this->enrichRegistration($registration->refresh(), [
                'occupied_count' => $occupied,
                'remaining_count' => max(0, (int) $activity->capacity - $occupied),
                'quota_released' => true,
            ]);
        });
    }

    /**
     * A-ACT-01: Admin activity list.
     */
    public function listActivities(array $filters = []): LengthAwarePaginator
    {
        $keyword = isset($filters['keyword']) ? trim((string) $filters['keyword']) : '';
        if (mb_strlen($keyword) > 100) {
            throw $this->validationError('keyword', '关键词长度不能超过100', 'max');
        }

        $category = isset($filters['category']) ? trim((string) $filters['category']) : '';
        if ($category !== '' && ! in_array($category, self::CATEGORIES, true)) {
            throw $this->validationError('category', '不支持的活动分类', 'in');
        }

        $publishStatus = isset($filters['publish_status']) ? trim((string) $filters['publish_status']) : '';
        if ($publishStatus !== '' && ! in_array($publishStatus, self::PUBLISH_STATUSES, true)) {
            throw $this->validationError('publish_status', '不支持的发布状态', 'in');
        }

        $displayStatus = isset($filters['display_status']) ? trim((string) $filters['display_status']) : '';
        if ($displayStatus !== '' && ! in_array($displayStatus, self::DISPLAY_STATUSES, true)) {
            throw $this->validationError('display_status', '不支持的活动展示状态', 'in');
        }

        $now = now();
        $query = Activity::query()
            ->withCount([
                'registrations as occupied_count' => function (Builder $builder): void {
                    $builder->whereIn('status', self::OCCUPIED_STATUSES);
                },
            ]);

        if ($keyword !== '') {
            $query->where(function (Builder $builder) use ($keyword): void {
                $builder->where('title', 'like', "%{$keyword}%")
                    ->orWhere('location', 'like', "%{$keyword}%")
                    ->orWhere('speaker', 'like', "%{$keyword}%");
            });
        }

        if ($category !== '') {
            $query->where('category', $category);
        }

        if ($publishStatus !== '') {
            $query->where('publish_status', $publishStatus);
        }

        if ($displayStatus !== '') {
            $this->applyDisplayStatusFilter($query, $displayStatus, $now);
        }

        $page = max(1, (int) ($filters['page'] ?? 1));
        $pageSize = min(100, max(1, (int) ($filters['page_size'] ?? 20)));

        $paginator = $query
            ->orderByDesc('id')
            ->paginate($pageSize, ['*'], 'page', $page);

        $paginator->getCollection()->transform(
            fn (Activity $activity): array => $this->formatAdminActivityItem($activity, $now),
        );

        return $paginator;
    }

    /**
     * Alias for A-ACT-01.
     */
    public function listAdminActivities(array $filters = []): LengthAwarePaginator
    {
        return $this->listActivities($filters);
    }

    /**
     * A-ACT-02: Admin activity detail.
     */
    public function getActivity(int $id): array
    {
        $activity = Activity::query()
            ->whereKey($id)
            ->withCount([
                'registrations as occupied_count' => function (Builder $builder): void {
                    $builder->whereIn('status', self::OCCUPIED_STATUSES);
                },
            ])
            ->first();

        if (! $activity instanceof Activity) {
            throw $this->error(40401, '活动不存在');
        }

        return $this->formatAdminActivityDetail($activity);
    }

    /**
     * A-ACT-03: Create an activity.
     */
    public function createActivity(AdminUser $admin, array $data): array
    {
        $title = trim((string) ($data['title'] ?? ''));
        if ($title === '') {
            throw $this->validationError('title', '活动标题不能为空', 'required');
        }

        $category = trim((string) ($data['category'] ?? ''));
        if (! in_array($category, self::CATEGORIES, true)) {
            throw $this->validationError('category', '不支持的活动分类', 'in');
        }

        $location = trim((string) ($data['location'] ?? ''));
        if ($location === '') {
            throw $this->validationError('location', '活动地点不能为空', 'required');
        }

        $startAt = $this->parseRequiredDateTime($data['start_at'] ?? null, 'start_at');
        $endAt = $this->parseRequiredDateTime($data['end_at'] ?? null, 'end_at');
        $registrationStartAt = $this->parseRequiredDateTime($data['registration_start_at'] ?? null, 'registration_start_at');
        $registrationEndAt = $this->parseRequiredDateTime($data['registration_end_at'] ?? null, 'registration_end_at');

        if (! array_key_exists('capacity', $data) || $data['capacity'] === null || $data['capacity'] === '') {
            throw $this->validationError('capacity', '活动容量不能为空', 'required');
        }
        $capacity = (int) $data['capacity'];

        $this->assertActivityTimeAndCapacityRules(
            $startAt,
            $endAt,
            $registrationStartAt,
            $registrationEndAt,
            $capacity,
        );

        $publishStatus = trim((string) ($data['publish_status'] ?? 'draft'));
        if ($publishStatus === '') {
            $publishStatus = 'draft';
        }
        if (! in_array($publishStatus, self::PUBLISH_STATUSES, true)) {
            throw $this->validationError('publish_status', '不支持的发布状态', 'in');
        }

        $requiresReview = array_key_exists('requires_review', $data)
            ? (bool) $data['requires_review']
            : true;

        return DB::transaction(function () use (
            $admin,
            $data,
            $title,
            $category,
            $location,
            $startAt,
            $endAt,
            $registrationStartAt,
            $registrationEndAt,
            $capacity,
            $publishStatus,
            $requiresReview,
        ): array {
            $activity = Activity::query()->create([
                'title' => $title,
                'category' => $category,
                'cover_image_path' => $this->nullableString($data['cover_image_path'] ?? null),
                'intro' => $this->sanitizeHtmlOrNull($data['intro'] ?? null),
                'notice' => $this->sanitizeHtmlOrNull($data['notice'] ?? null),
                'start_at' => $startAt,
                'end_at' => $endAt,
                'location' => $location,
                'registration_start_at' => $registrationStartAt,
                'registration_end_at' => $registrationEndAt,
                'capacity' => $capacity,
                'requires_review' => $requiresReview,
                'speaker' => $this->nullableString($data['speaker'] ?? null),
                'publish_status' => $publishStatus,
            ]);

            $this->operationLogService->recordBusinessOperation(
                admin: $admin,
                module: 'activity',
                action: 'create',
                summary: '新增科普活动',
                targetType: 'activity',
                targetId: (int) $activity->id,
                detail: [
                    'activity_id' => (int) $activity->id,
                    'title' => $activity->title,
                    'category' => $activity->category,
                    'publish_status' => $activity->publish_status,
                    'capacity' => (int) $activity->capacity,
                    'requires_review' => (bool) $activity->requires_review,
                ],
            );

            return [
                'id' => (int) $activity->id,
                'title' => $activity->title,
                'category' => $activity->category,
                'publish_status' => $activity->publish_status,
                'capacity' => (int) $activity->capacity,
                'requires_review' => (bool) $activity->requires_review,
            ];
        });
    }

    /**
     * Alias for A-ACT-03.
     */
    public function create(AdminUser $admin, array $data): array
    {
        return $this->createActivity($admin, $data);
    }

    /**
     * A-ACT-04: Update an activity and enforce capacity >= occupied.
     */
    public function updateActivity(AdminUser $admin, int $id, array $data): array
    {
        if (array_key_exists('publish_status', $data)) {
            throw $this->validationError('publish_status', '发布状态请通过状态修改接口调整', 'prohibited');
        }

        $provided = [];
        foreach (self::UPDATABLE_FIELDS as $field) {
            if (array_key_exists($field, $data)) {
                $provided[$field] = $data[$field];
            }
        }

        if ($provided === []) {
            throw $this->validationError('activity', '至少需要提交一个可修改字段', 'required');
        }

        return DB::transaction(function () use ($admin, $id, $provided): array {
            $activity = Activity::query()
                ->whereKey($id)
                ->lockForUpdate()
                ->first();

            if (! $activity instanceof Activity) {
                throw $this->error(40401, '活动不存在');
            }

            $title = array_key_exists('title', $provided)
                ? trim((string) $provided['title'])
                : (string) $activity->title;
            if ($title === '') {
                throw $this->validationError('title', '活动标题不能为空', 'required');
            }

            $category = array_key_exists('category', $provided)
                ? trim((string) $provided['category'])
                : (string) $activity->category;
            if (! in_array($category, self::CATEGORIES, true)) {
                throw $this->validationError('category', '不支持的活动分类', 'in');
            }

            $location = array_key_exists('location', $provided)
                ? trim((string) $provided['location'])
                : (string) $activity->location;
            if ($location === '') {
                throw $this->validationError('location', '活动地点不能为空', 'required');
            }

            $startAt = array_key_exists('start_at', $provided)
                ? $this->parseRequiredDateTime($provided['start_at'], 'start_at')
                : Carbon::instance($activity->start_at);
            $endAt = array_key_exists('end_at', $provided)
                ? $this->parseRequiredDateTime($provided['end_at'], 'end_at')
                : Carbon::instance($activity->end_at);
            $registrationStartAt = array_key_exists('registration_start_at', $provided)
                ? $this->parseRequiredDateTime($provided['registration_start_at'], 'registration_start_at')
                : Carbon::instance($activity->registration_start_at);
            $registrationEndAt = array_key_exists('registration_end_at', $provided)
                ? $this->parseRequiredDateTime($provided['registration_end_at'], 'registration_end_at')
                : Carbon::instance($activity->registration_end_at);

            $capacity = array_key_exists('capacity', $provided)
                ? (int) $provided['capacity']
                : (int) $activity->capacity;

            $this->assertActivityTimeAndCapacityRules(
                $startAt,
                $endAt,
                $registrationStartAt,
                $registrationEndAt,
                $capacity,
            );

            $occupied = $this->occupiedCount((int) $activity->id);
            if (array_key_exists('capacity', $provided) && $capacity < $occupied) {
                throw $this->error(40908, '活动容量不能低于当前已占用名额');
            }

            $changes = [];

            $this->setComparableChange($changes, 'title', $activity->title, $title);
            $activity->title = $title;

            $this->setComparableChange($changes, 'category', $activity->category, $category);
            $activity->category = $category;

            if (array_key_exists('cover_image_path', $provided)) {
                $value = $this->nullableString($provided['cover_image_path']);
                $this->setComparableChange($changes, 'cover_image_path', $activity->cover_image_path, $value);
                $activity->cover_image_path = $value;
            }

            if (array_key_exists('intro', $provided)) {
                $value = $this->sanitizeHtmlOrNull($provided['intro']);
                $this->setComparableChange($changes, 'intro', $activity->intro, $value);
                $activity->intro = $value;
            }

            if (array_key_exists('notice', $provided)) {
                $value = $this->sanitizeHtmlOrNull($provided['notice']);
                $this->setComparableChange($changes, 'notice', $activity->notice, $value);
                $activity->notice = $value;
            }

            if (array_key_exists('start_at', $provided)) {
                $this->setComparableChange($changes, 'start_at', $this->formatDateTime($activity->start_at), $startAt->toIso8601String());
                $activity->start_at = $startAt;
            }

            if (array_key_exists('end_at', $provided)) {
                $this->setComparableChange($changes, 'end_at', $this->formatDateTime($activity->end_at), $endAt->toIso8601String());
                $activity->end_at = $endAt;
            }

            $this->setComparableChange($changes, 'location', $activity->location, $location);
            $activity->location = $location;

            if (array_key_exists('registration_start_at', $provided)) {
                $this->setComparableChange($changes, 'registration_start_at', $this->formatDateTime($activity->registration_start_at), $registrationStartAt->toIso8601String());
                $activity->registration_start_at = $registrationStartAt;
            }

            if (array_key_exists('registration_end_at', $provided)) {
                $this->setComparableChange($changes, 'registration_end_at', $this->formatDateTime($activity->registration_end_at), $registrationEndAt->toIso8601String());
                $activity->registration_end_at = $registrationEndAt;
            }

            if (array_key_exists('capacity', $provided)) {
                $this->setComparableChange($changes, 'capacity', (int) $activity->capacity, $capacity);
                $activity->capacity = $capacity;
            }

            if (array_key_exists('requires_review', $provided)) {
                $value = (bool) $provided['requires_review'];
                $this->setComparableChange($changes, 'requires_review', (bool) $activity->requires_review, $value);
                $activity->requires_review = $value;
            }

            if (array_key_exists('speaker', $provided)) {
                $value = $this->nullableString($provided['speaker']);
                $this->setComparableChange($changes, 'speaker', $activity->speaker, $value);
                $activity->speaker = $value;
            }

            $activity->save();

            $this->operationLogService->recordBusinessOperation(
                admin: $admin,
                module: 'activity',
                action: 'update',
                summary: '修改科普活动',
                targetType: 'activity',
                targetId: (int) $activity->id,
                detail: [
                    'activity_id' => (int) $activity->id,
                    'changes' => $changes,
                ],
            );

            $occupiedAfter = $this->occupiedCount((int) $activity->id);

            return [
                'id' => (int) $activity->id,
                'capacity' => (int) $activity->capacity,
                'occupied_count' => $occupiedAfter,
                'updated' => true,
            ];
        });
    }

    /**
     * Alias for A-ACT-04.
     */
    public function update(AdminUser $admin, int $id, array $data): array
    {
        return $this->updateActivity($admin, $id, $data);
    }

    /**
     * A-ACT-05: Change activity publish status without deleting registrations.
     */
    public function updateActivityStatus(AdminUser $admin, int $id, string $publishStatus): array
    {
        $publishStatus = trim($publishStatus);
        if (! in_array($publishStatus, self::PUBLISH_STATUSES, true)) {
            throw $this->validationError('publish_status', '不支持的发布状态', 'in');
        }

        return DB::transaction(function () use ($admin, $id, $publishStatus): array {
            $activity = Activity::query()
                ->whereKey($id)
                ->lockForUpdate()
                ->first();

            if (! $activity instanceof Activity) {
                throw $this->error(40401, '活动不存在');
            }

            if ($publishStatus === 'published') {
                $this->assertActivityPublishable($activity);
            }

            $previousStatus = (string) $activity->publish_status;
            $activity->publish_status = $publishStatus;
            $activity->save();

            $this->operationLogService->recordBusinessOperation(
                admin: $admin,
                module: 'activity',
                action: 'update_status',
                summary: '修改科普活动发布状态',
                targetType: 'activity',
                targetId: (int) $activity->id,
                detail: [
                    'activity_id' => (int) $activity->id,
                    'from' => $previousStatus,
                    'to' => $publishStatus,
                ],
            );

            $displayStatus = $this->deriveDisplayStatus($activity);

            return [
                'id' => (int) $activity->id,
                'publish_status' => (string) $activity->publish_status,
                'display_status' => $displayStatus,
                'display_status_label' => self::DISPLAY_STATUS_LABELS[$displayStatus] ?? $displayStatus,
            ];
        });
    }

    /**
     * Alias for A-ACT-05.
     */
    public function updateStatus(AdminUser $admin, int $id, string $publishStatus): array
    {
        return $this->updateActivityStatus($admin, $id, $publishStatus);
    }

    /**
     * A-ACT-06: Soft delete an activity while preserving registration history.
     */
    public function deleteActivity(AdminUser $admin, int $id): array
    {
        $existing = Activity::withTrashed()->find($id);
        if (! $existing instanceof Activity) {
            throw $this->error(40401, '活动不存在');
        }

        if ($existing->trashed()) {
            return [
                'id' => (int) $existing->id,
                'deleted' => true,
                'registrations_preserved' => true,
            ];
        }

        return DB::transaction(function () use ($admin, $id): array {
            $activity = Activity::withTrashed()
                ->whereKey($id)
                ->lockForUpdate()
                ->first();

            if (! $activity instanceof Activity) {
                throw $this->error(40401, '活动不存在');
            }

            if ($activity->trashed()) {
                return [
                    'id' => (int) $activity->id,
                    'deleted' => true,
                    'registrations_preserved' => true,
                ];
            }

            $activity->delete();

            $this->operationLogService->recordBusinessOperation(
                admin: $admin,
                module: 'activity',
                action: 'delete',
                summary: '删除科普活动',
                targetType: 'activity',
                targetId: (int) $activity->id,
                detail: [
                    'activity_id' => (int) $activity->id,
                    'title' => $activity->title,
                    'registrations_preserved' => true,
                ],
            );

            return [
                'id' => (int) $activity->id,
                'deleted' => true,
                'registrations_preserved' => true,
            ];
        });
    }

    /**
     * Alias for A-ACT-06.
     */
    public function delete(AdminUser $admin, int $id): array
    {
        return $this->deleteActivity($admin, $id);
    }

    /**
     * A-ACT-07: Admin activity registration roster and summary.
     *
     * @return array{paginator: LengthAwarePaginator, summary: array<string, int>}
     */
    public function listActivityRegistrations(int $activityId, array $filters = []): array
    {
        $activity = Activity::query()->find($activityId);
        if (! $activity instanceof Activity) {
            throw $this->error(40401, '活动不存在');
        }

        $statuses = $this->normalizeRegistrationStatusFilter($filters['status'] ?? null);

        $keyword = isset($filters['keyword']) ? trim((string) $filters['keyword']) : '';
        if (mb_strlen($keyword) > 100) {
            throw $this->validationError('keyword', '关键词长度不能超过100', 'max');
        }

        $page = max(1, (int) ($filters['page'] ?? 1));
        $pageSize = min(100, max(1, (int) ($filters['page_size'] ?? 20)));

        $query = ActivityRegistration::query()
            ->where('activity_id', $activityId)
            ->with('user');

        if ($statuses !== []) {
            $query->whereIn('status', $statuses);
        }

        if ($keyword !== '') {
            $query->whereHas('user', function (Builder $builder) use ($keyword): void {
                $builder->where('real_name', 'like', "%{$keyword}%")
                    ->orWhere('nickname', 'like', "%{$keyword}%")
                    ->orWhere('student_staff_no', 'like', "%{$keyword}%")
                    ->orWhere('phone', 'like', "%{$keyword}%");
            });
        }

        $paginator = $query
            ->orderByDesc('registered_at')
            ->orderByDesc('id')
            ->paginate($pageSize, ['*'], 'page', $page);

        $paginator->getCollection()->transform(
            fn (ActivityRegistration $registration): array => $this->formatAdminRegistrationItem($registration),
        );

        return [
            'paginator' => $paginator,
            'summary' => $this->activityRegistrationSummary($activity),
        ];
    }

    /**
     * Alias for A-ACT-07.
     */
    public function listRegistrations(int $activityId, array $filters = []): array
    {
        return $this->listActivityRegistrations($activityId, $filters);
    }

    /**
     * A-ACT-08: Approve a pending registration; notification is sent after commit.
     */
    public function approve(AdminUser $admin, int $registrationId, ?string $note = null): ActivityRegistration
    {
        $trimmedNote = $note !== null ? trim($note) : '';
        if (mb_strlen($trimmedNote) > 1000) {
            throw $this->validationError('review_note', '审核意见长度不能超过1000', 'max');
        }

        $lookup = $this->findRegistrationOrFail($registrationId);

        [$registration, $activity] = DB::transaction(function () use ($admin, $registrationId, $lookup, $trimmedNote): array {
            $activity = $this->lockActivityForRegistration($lookup);
            $registration = $this->lockRegistrationOrFail($registrationId);

            if ($registration->status !== 'pending_review') {
                throw $this->error(40901, '仅待审核报名可通过');
            }

            $registration->status = 'approved';
            $registration->reviewed_by = (int) $admin->id;
            $registration->reviewed_at = now();
            $registration->review_note = $trimmedNote !== '' ? $trimmedNote : null;
            $registration->save();

            $this->operationLogService->recordBusinessOperation(
                admin: $admin,
                module: 'activity',
                action: 'approve',
                summary: '活动报名审核通过',
                targetType: 'activity_registration',
                targetId: (int) $registration->id,
                detail: [
                    'registration_id' => (int) $registration->id,
                    'activity_id' => (int) $activity->id,
                    'status' => 'approved',
                    'review_note' => $registration->review_note,
                ],
            );

            $occupied = $this->occupiedCount((int) $activity->id);
            $registration = $this->enrichRegistration($registration->refresh(), [
                'occupied_count' => $occupied,
                'remaining_count' => max(0, (int) $activity->capacity - $occupied),
            ]);

            return [$registration, $activity];
        });

        $this->notifyRegistrationSafely($registration, 'activity_registration_approved', (string) $activity->title);

        return $registration;
    }

    /**
     * A-ACT-09: Reject a pending registration and release quota; notification after commit.
     */
    public function reject(AdminUser $admin, int $registrationId, string $note): ActivityRegistration
    {
        $trimmedNote = trim($note);
        if ($trimmedNote === '') {
            throw $this->validationError('review_note', '拒绝原因必填', 'required');
        }
        if (mb_strlen($trimmedNote) > 1000) {
            throw $this->validationError('review_note', '拒绝原因长度不能超过1000', 'max');
        }

        $lookup = $this->findRegistrationOrFail($registrationId);

        [$registration, $activity] = DB::transaction(function () use ($admin, $registrationId, $lookup, $trimmedNote): array {
            $activity = $this->lockActivityForRegistration($lookup);
            $registration = $this->lockRegistrationOrFail($registrationId);

            if ($registration->status !== 'pending_review') {
                throw $this->error(40901, '仅待审核报名可拒绝');
            }

            $registration->status = 'rejected';
            $registration->reviewed_by = (int) $admin->id;
            $registration->reviewed_at = now();
            $registration->review_note = $trimmedNote;
            $registration->save();

            $this->operationLogService->recordBusinessOperation(
                admin: $admin,
                module: 'activity',
                action: 'reject',
                summary: '活动报名审核拒绝',
                targetType: 'activity_registration',
                targetId: (int) $registration->id,
                detail: [
                    'registration_id' => (int) $registration->id,
                    'activity_id' => (int) $activity->id,
                    'status' => 'rejected',
                    'review_note' => $registration->review_note,
                ],
            );

            $occupied = $this->occupiedCount((int) $activity->id);
            $registration = $this->enrichRegistration($registration->refresh(), [
                'occupied_count' => $occupied,
                'remaining_count' => max(0, (int) $activity->capacity - $occupied),
                'quota_released' => true,
            ]);

            return [$registration, $activity];
        });

        $this->notifyRegistrationSafely(
            $registration,
            'activity_registration_rejected',
            (string) $activity->title,
            (string) $registration->review_note,
        );

        return $registration;
    }

    /**
     * A-ACT-10: Admin cancels a pending/approved registration and releases quota.
     */
    public function cancelByAdmin(AdminUser $admin, int $registrationId, string $reason): ActivityRegistration
    {
        $trimmedReason = trim($reason);
        if ($trimmedReason === '') {
            throw $this->validationError('cancel_reason', '取消原因必填', 'required');
        }
        if (mb_strlen($trimmedReason) > 1000) {
            throw $this->validationError('cancel_reason', '取消原因长度不能超过1000', 'max');
        }

        $lookup = $this->findRegistrationOrFail($registrationId);

        return DB::transaction(function () use ($admin, $registrationId, $lookup, $trimmedReason): ActivityRegistration {
            $activity = $this->lockActivityForRegistration($lookup);
            $registration = $this->lockRegistrationOrFail($registrationId);

            if ($registration->status === 'cancelled') {
                $occupied = $this->occupiedCount((int) $activity->id);

                return $this->enrichRegistration($registration, [
                    'occupied_count' => $occupied,
                    'remaining_count' => max(0, (int) $activity->capacity - $occupied),
                    'quota_released' => true,
                ]);
            }

            if (! in_array($registration->status, ['pending_review', 'approved'], true)) {
                throw $this->error(40901, '当前报名状态不可取消');
            }

            $now = now();
            $registration->status = 'cancelled';
            $registration->cancelled_by_type = 'admin';
            $registration->cancelled_by_admin_id = (int) $admin->id;
            $registration->cancelled_at = $now;
            $registration->cancel_reason = $trimmedReason;
            $registration->save();

            $this->operationLogService->recordBusinessOperation(
                admin: $admin,
                module: 'activity',
                action: 'cancel',
                summary: '后台取消活动报名',
                targetType: 'activity_registration',
                targetId: (int) $registration->id,
                detail: [
                    'registration_id' => (int) $registration->id,
                    'activity_id' => (int) $activity->id,
                    'status' => 'cancelled',
                    'cancel_reason' => $registration->cancel_reason,
                ],
            );

            $occupied = $this->occupiedCount((int) $activity->id);

            return $this->enrichRegistration($registration->refresh(), [
                'occupied_count' => $occupied,
                'remaining_count' => max(0, (int) $activity->capacity - $occupied),
                'quota_released' => true,
            ]);
        });
    }

    /**
     * A-ACT-11: Record attendance result after activity end for approved registrations.
     */
    public function recordAttendance(
        AdminUser $admin,
        int $registrationId,
        string $attendanceStatus,
        ?string $note = null,
    ): ActivityRegistration {
        $attendanceStatus = trim($attendanceStatus);
        if (! in_array($attendanceStatus, ['attended', 'no_show'], true)) {
            throw $this->validationError('result', '到场结果仅支持 attended 或 no_show', 'in');
        }

        $trimmedNote = $note !== null ? trim($note) : '';
        if (mb_strlen($trimmedNote) > 1000) {
            throw $this->validationError('attendance_note', '到场备注长度不能超过1000', 'max');
        }

        $lookup = $this->findRegistrationOrFail($registrationId);

        return DB::transaction(function () use ($admin, $registrationId, $lookup, $attendanceStatus, $trimmedNote): ActivityRegistration {
            $activity = $this->lockActivityForRegistration($lookup);
            $registration = $this->lockRegistrationOrFail($registrationId);

            $now = now();
            if (! $now->gt($activity->end_at)) {
                throw $this->error(42204, '活动结束后方可登记到场结果');
            }

            if ($registration->status !== 'approved') {
                throw $this->error(40901, '仅已通过且活动结束后的报名可登记到场');
            }

            $registration->status = $attendanceStatus;
            $registration->attendance_recorded_by = (int) $admin->id;
            $registration->attendance_recorded_at = $now;
            $registration->attendance_note = $trimmedNote !== '' ? $trimmedNote : null;
            $registration->save();

            $this->operationLogService->recordBusinessOperation(
                admin: $admin,
                module: 'activity',
                action: 'record_attendance',
                summary: '登记活动到场结果',
                targetType: 'activity_registration',
                targetId: (int) $registration->id,
                detail: [
                    'registration_id' => (int) $registration->id,
                    'activity_id' => (int) $activity->id,
                    'status' => $attendanceStatus,
                    'attendance_note' => $registration->attendance_note,
                ],
            );

            $occupied = $this->occupiedCount((int) $activity->id);

            return $this->enrichRegistration($registration->refresh(), [
                'occupied_count' => $occupied,
                'remaining_count' => max(0, (int) $activity->capacity - $occupied),
            ]);
        });
    }

    /**
     * @return array<string, mixed>
     */
    private function formatPublicActivityItem(Activity $activity, ?Carbon $now = null): array
    {
        $occupied = $this->occupiedCountFromModel($activity);
        $capacity = (int) $activity->capacity;
        $displayStatus = $this->deriveDisplayStatus($activity, $now);

        return [
            'id' => (int) $activity->id,
            'title' => $activity->title,
            'category' => $activity->category,
            'category_label' => self::CATEGORY_LABELS[$activity->category] ?? $activity->category,
            'cover_url' => $activity->cover_image_path,
            'start_at' => $this->formatDateTime($activity->start_at),
            'end_at' => $this->formatDateTime($activity->end_at),
            'location' => $activity->location,
            'registration_start_at' => $this->formatDateTime($activity->registration_start_at),
            'registration_end_at' => $this->formatDateTime($activity->registration_end_at),
            'capacity' => $capacity,
            'occupied_count' => $occupied,
            'remaining_count' => max(0, $capacity - $occupied),
            'requires_review' => (bool) $activity->requires_review,
            'display_status' => $displayStatus,
            'display_status_label' => self::DISPLAY_STATUS_LABELS[$displayStatus] ?? $displayStatus,
        ];
    }

    /**
     * @param  array<string, mixed>|null  $myRegistration
     * @return array<string, mixed>
     */
    private function formatPublicActivityDetail(Activity $activity, ?array $myRegistration): array
    {
        $detail = $this->formatPublicActivityItem($activity);
        $detail['cover_image_path'] = $activity->cover_image_path;
        $detail['intro'] = $activity->intro;
        $detail['notice'] = $activity->notice;
        $detail['speaker'] = $activity->speaker;
        $detail['my_registration'] = $myRegistration;

        return $detail;
    }

    /**
     * @return array<string, mixed>
     */
    private function formatAdminActivityItem(Activity $activity, ?Carbon $now = null): array
    {
        $occupied = $this->occupiedCountFromModel($activity);
        $capacity = (int) $activity->capacity;
        $displayStatus = $this->deriveDisplayStatus($activity, $now);

        return [
            'id' => (int) $activity->id,
            'title' => $activity->title,
            'category' => $activity->category,
            'category_label' => self::CATEGORY_LABELS[$activity->category] ?? $activity->category,
            'start_at' => $this->formatDateTime($activity->start_at),
            'end_at' => $this->formatDateTime($activity->end_at),
            'location' => $activity->location,
            'publish_status' => $activity->publish_status,
            'display_status' => $displayStatus,
            'display_status_label' => self::DISPLAY_STATUS_LABELS[$displayStatus] ?? $displayStatus,
            'capacity' => $capacity,
            'occupied_count' => $occupied,
            'remaining_count' => max(0, $capacity - $occupied),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function formatAdminActivityDetail(Activity $activity): array
    {
        $occupied = $this->occupiedCountFromModel($activity);
        $capacity = (int) $activity->capacity;
        $displayStatus = $this->deriveDisplayStatus($activity);

        return [
            'id' => (int) $activity->id,
            'title' => $activity->title,
            'category' => $activity->category,
            'category_label' => self::CATEGORY_LABELS[$activity->category] ?? $activity->category,
            'cover_image_path' => $activity->cover_image_path,
            'intro' => $activity->intro,
            'notice' => $activity->notice,
            'start_at' => $this->formatDateTime($activity->start_at),
            'end_at' => $this->formatDateTime($activity->end_at),
            'location' => $activity->location,
            'registration_start_at' => $this->formatDateTime($activity->registration_start_at),
            'registration_end_at' => $this->formatDateTime($activity->registration_end_at),
            'capacity' => $capacity,
            'requires_review' => (bool) $activity->requires_review,
            'speaker' => $activity->speaker,
            'publish_status' => $activity->publish_status,
            'display_status' => $displayStatus,
            'display_status_label' => self::DISPLAY_STATUS_LABELS[$displayStatus] ?? $displayStatus,
            'occupied_count' => $occupied,
            'remaining_count' => max(0, $capacity - $occupied),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function formatMyRegistrationItem(ActivityRegistration $registration): array
    {
        $status = (string) $registration->status;
        $activity = $registration->activity;

        return [
            'id' => (int) $registration->id,
            'activity' => $activity instanceof Activity ? [
                'id' => (int) $activity->id,
                'title' => $activity->title,
                'start_at' => $this->formatDateTime($activity->start_at),
                'location' => $activity->location,
            ] : null,
            'status' => $status,
            'status_label' => self::REGISTRATION_STATUS_LABELS[$status] ?? $status,
            'registered_at' => $this->formatDateTime($registration->registered_at),
            'cancel_reason' => $registration->cancel_reason,
            'review_note' => $registration->review_note,
            'attendance' => $this->formatAttendanceSummary($registration),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function formatMyRegistrationDetail(ActivityRegistration $registration): array
    {
        $status = (string) $registration->status;
        $activity = $registration->activity;

        $review = [
            'reviewer_name' => $registration->reviewer?->name,
            'reviewed_at' => $this->formatDateTime($registration->reviewed_at),
            'review_note' => $registration->review_note,
        ];

        $cancellation = null;
        if ($registration->cancelled_at !== null || $status === 'cancelled') {
            $cancellation = [
                'cancelled_by_type' => $registration->cancelled_by_type,
                'cancelled_by_admin_id' => $registration->cancelled_by_admin_id !== null
                    ? (int) $registration->cancelled_by_admin_id
                    : null,
                'cancelled_by_name' => $registration->cancelledByAdmin?->name,
                'cancelled_at' => $this->formatDateTime($registration->cancelled_at),
                'cancel_reason' => $registration->cancel_reason,
            ];
        }

        return [
            'id' => (int) $registration->id,
            'activity' => $activity instanceof Activity ? [
                'id' => (int) $activity->id,
                'title' => $activity->title,
            ] : null,
            'status' => $status,
            'status_label' => self::REGISTRATION_STATUS_LABELS[$status] ?? $status,
            'registered_at' => $this->formatDateTime($registration->registered_at),
            'review' => $review,
            'cancellation' => $cancellation,
            'attendance' => $this->formatAttendanceDetail($registration),
            'created_at' => $this->formatDateTime($registration->created_at),
            'updated_at' => $this->formatDateTime($registration->updated_at),
        ];
    }

    /**
     * @return array<string, mixed>|null
     */
    private function formatAttendanceSummary(ActivityRegistration $registration): ?array
    {
        $status = (string) $registration->status;
        if (! in_array($status, ['attended', 'no_show'], true) && $registration->attendance_recorded_at === null) {
            return null;
        }

        return [
            'result' => $status,
            'recorded_at' => $this->formatDateTime($registration->attendance_recorded_at),
            'note' => $registration->attendance_note,
        ];
    }

    /**
     * @return array<string, mixed>|null
     */
    private function formatAttendanceDetail(ActivityRegistration $registration): ?array
    {
        $status = (string) $registration->status;
        if (! in_array($status, ['attended', 'no_show'], true) && $registration->attendance_recorded_at === null) {
            return null;
        }

        return [
            'result' => $status,
            'status' => $status,
            'status_label' => self::REGISTRATION_STATUS_LABELS[$status] ?? $status,
            'recorded_at' => $this->formatDateTime($registration->attendance_recorded_at),
            'note' => $registration->attendance_note,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function formatAdminRegistrationItem(ActivityRegistration $registration): array
    {
        $status = (string) $registration->status;
        $user = $registration->user;

        return [
            'id' => (int) $registration->id,
            'user_id' => (int) $registration->user_id,
            'user_name' => $user?->real_name ?: ($user?->nickname ?? ''),
            'student_staff_no' => $user?->student_staff_no,
            'phone' => $this->maskPhone($user?->phone),
            'registered_at' => $this->formatDateTime($registration->registered_at),
            'status' => $status,
            'status_label' => self::REGISTRATION_STATUS_LABELS[$status] ?? $status,
        ];
    }

    /**
     * @return array<string, int>
     */
    private function activityRegistrationSummary(Activity $activity): array
    {
        $row = ActivityRegistration::query()
            ->where('activity_id', (int) $activity->id)
            ->selectRaw(
                "COUNT(*) AS registration_total,
                 COALESCE(SUM(CASE WHEN status = 'pending_review' THEN 1 ELSE 0 END), 0) AS pending_review,
                 COALESCE(SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END), 0) AS approved,
                 COALESCE(SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END), 0) AS rejected,
                 COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled,
                 COALESCE(SUM(CASE WHEN status = 'attended' THEN 1 ELSE 0 END), 0) AS attended,
                 COALESCE(SUM(CASE WHEN status = 'no_show' THEN 1 ELSE 0 END), 0) AS no_show"
            )
            ->first();

        $pending = (int) ($row->pending_review ?? 0);
        $approved = (int) ($row->approved ?? 0);
        $attended = (int) ($row->attended ?? 0);
        $noShow = (int) ($row->no_show ?? 0);
        $occupied = $pending + $approved + $attended + $noShow;

        return [
            'registration_total' => (int) ($row->registration_total ?? 0),
            'pending_review' => $pending,
            'approved' => $approved,
            'rejected' => (int) ($row->rejected ?? 0),
            'cancelled' => (int) ($row->cancelled ?? 0),
            'attended' => $attended,
            'no_show' => $noShow,
            'occupied' => $occupied,
            'remaining' => max(0, (int) $activity->capacity - $occupied),
        ];
    }

    private function occupiedCount(int $activityId): int
    {
        return ActivityRegistration::query()
            ->where('activity_id', $activityId)
            ->whereIn('status', self::OCCUPIED_STATUSES)
            ->count();
    }

    private function occupiedCountFromModel(Activity $activity): int
    {
        $count = $activity->getAttribute('occupied_count');
        if ($count !== null) {
            return (int) $count;
        }

        return $this->occupiedCount((int) $activity->id);
    }

    private function deriveDisplayStatus(Activity $activity, ?Carbon $now = null): string
    {
        $now ??= now();

        if ($activity->end_at !== null && $now->gt($activity->end_at)) {
            return 'ended';
        }

        if ($activity->start_at !== null && $now->gte($activity->start_at)) {
            return 'ongoing';
        }

        if ($activity->registration_end_at !== null && $now->gt($activity->registration_end_at)) {
            return 'registration_closed';
        }

        if ($activity->registration_start_at !== null && $now->gte($activity->registration_start_at)) {
            return 'registration_open';
        }

        return 'not_started';
    }

    private function applyDisplayStatusFilter(Builder $query, string $displayStatus, Carbon $now): void
    {
        $query->where(function (Builder $builder) use ($displayStatus, $now): void {
            switch ($displayStatus) {
                case 'ended':
                    $builder->where('end_at', '<', $now);
                    break;
                case 'ongoing':
                    $builder->where('start_at', '<=', $now)
                        ->where('end_at', '>=', $now);
                    break;
                case 'registration_closed':
                    $builder->where('start_at', '>', $now)
                        ->where('registration_end_at', '<', $now);
                    break;
                case 'registration_open':
                    $builder->where('start_at', '>', $now)
                        ->where('registration_start_at', '<=', $now)
                        ->where('registration_end_at', '>=', $now);
                    break;
                case 'not_started':
                default:
                    $builder->where('start_at', '>', $now)
                        ->where('registration_start_at', '>', $now);
                    break;
            }
        });
    }

    /**
     * @return list<string>
     */
    private function normalizeRegistrationStatusFilter(mixed $status): array
    {
        if ($status === null || $status === '') {
            return [];
        }

        $values = is_array($status) ? $status : explode(',', (string) $status);
        $normalized = [];

        foreach ($values as $value) {
            $value = trim((string) $value);
            if ($value === '') {
                continue;
            }
            if (! in_array($value, self::REGISTRATION_STATUSES, true)) {
                throw $this->validationError('status', '不支持的报名状态', 'in');
            }
            $normalized[] = $value;
        }

        return array_values(array_unique($normalized));
    }

    private function parseRequiredDateTime(mixed $value, string $field): Carbon
    {
        if ($value === null || $value === '') {
            throw $this->validationError($field, '时间不能为空', 'required');
        }

        try {
            return Carbon::parse($value);
        } catch (Throwable) {
            throw $this->validationError($field, '时间格式不合法', 'date');
        }
    }

    private function assertActivityTimeAndCapacityRules(
        Carbon $startAt,
        Carbon $endAt,
        Carbon $registrationStartAt,
        Carbon $registrationEndAt,
        int $capacity,
    ): void {
        if (! $endAt->gt($startAt)) {
            throw $this->validationError('end_at', '时间或容量规则不合法', 'after_or_equal');
        }

        if (! $registrationStartAt->lt($registrationEndAt)) {
            throw $this->validationError('registration_end_at', '时间或容量规则不合法', 'after');
        }

        if ($registrationEndAt->gt($startAt)) {
            throw $this->validationError('registration_end_at', '时间或容量规则不合法', 'before_or_equal');
        }

        if ($capacity <= 0) {
            throw $this->validationError('capacity', '时间或容量规则不合法', 'min');
        }
    }

    private function assertActivityPublishable(Activity $activity): void
    {
        $valid = trim((string) $activity->title) !== ''
            && in_array((string) $activity->category, self::CATEGORIES, true)
            && trim((string) $activity->location) !== ''
            && $activity->start_at !== null
            && $activity->end_at !== null
            && $activity->registration_start_at !== null
            && $activity->registration_end_at !== null
            && (int) $activity->capacity > 0;

        if ($valid) {
            $valid = $activity->end_at->gt($activity->start_at)
                && $activity->registration_start_at->lt($activity->registration_end_at)
                && $activity->registration_end_at->lte($activity->start_at);
        }

        if (! $valid) {
            throw $this->validationError('activity', '活动必填信息不完整，无法发布', 'required');
        }
    }

    private function findRegistrationOrFail(int $registrationId): ActivityRegistration
    {
        $registration = ActivityRegistration::query()->find($registrationId);
        if (! $registration instanceof ActivityRegistration) {
            throw $this->error(40401, '报名记录不存在');
        }

        return $registration;
    }

    private function lockActivityForRegistration(ActivityRegistration $registration): Activity
    {
        $activity = Activity::withTrashed()
            ->whereKey((int) $registration->activity_id)
            ->lockForUpdate()
            ->first();

        if (! $activity instanceof Activity) {
            throw $this->error(40401, '活动不存在');
        }

        return $activity;
    }

    private function lockRegistrationOrFail(int $registrationId): ActivityRegistration
    {
        $registration = ActivityRegistration::query()
            ->whereKey($registrationId)
            ->lockForUpdate()
            ->first();

        if (! $registration instanceof ActivityRegistration) {
            throw $this->error(40401, '报名记录不存在');
        }

        return $registration;
    }

    /**
     * @param  array<string, mixed>  $extra
     */
    private function enrichRegistration(ActivityRegistration $registration, array $extra = []): ActivityRegistration
    {
        $status = (string) $registration->status;
        $registration->setAttribute('status_label', self::REGISTRATION_STATUS_LABELS[$status] ?? $status);

        foreach ($extra as $key => $value) {
            $registration->setAttribute($key, $value);
        }

        return $registration;
    }

    private function notifyRegistrationSafely(
        ActivityRegistration $registration,
        string $notificationType,
        string $activityTitle,
        ?string $note = null,
    ): void {
        try {
            [$title, $content] = match ($notificationType) {
                'activity_registration_approved' => [
                    '活动报名审核通过',
                    sprintf('您报名的活动“%s”已审核通过，请按时参加。', $activityTitle),
                ],
                'activity_registration_rejected' => [
                    '活动报名未通过',
                    sprintf(
                        '您报名的活动“%s”未通过审核：%s',
                        $activityTitle,
                        $note !== null && trim($note) !== '' ? trim($note) : '请查看审核说明',
                    ),
                ],
                default => ['', ''],
            };

            if ($title === '') {
                return;
            }

            $this->notificationService->sendForActivityRegistration(
                userId: (int) $registration->user_id,
                registrationId: (int) $registration->id,
                notificationType: $notificationType,
                title: $title,
                content: $content,
                dedupKey: sprintf(
                    'activity_registration:%d:%s',
                    (int) $registration->id,
                    $notificationType,
                ),
            );
        } catch (Throwable) {
            // Notification failure must not roll back or fail the business operation.
        }
    }

    /**
     * @param  array<string, array{from: mixed, to: mixed}>  $changes
     */
    private function setComparableChange(array &$changes, string $field, mixed $from, mixed $to): void
    {
        if ($this->comparableValue($from) !== $this->comparableValue($to)) {
            $changes[$field] = [
                'from' => $this->comparableValue($from),
                'to' => $this->comparableValue($to),
            ];
        }
    }

    private function comparableValue(mixed $value): mixed
    {
        if ($value instanceof DateTimeInterface) {
            return Carbon::instance($value)->toIso8601String();
        }

        if (is_bool($value)) {
            return $value ? 1 : 0;
        }

        if ($value === null) {
            return null;
        }

        return is_scalar($value) ? (string) $value : $value;
    }

    private function nullableString(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $trimmed = trim((string) $value);

        return $trimmed === '' ? null : $trimmed;
    }

    private function sanitizeHtmlOrNull(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $raw = (string) $value;
        if (trim($raw) === '') {
            return null;
        }

        $sanitized = HtmlSanitizer::sanitize($raw);

        return trim($sanitized) === '' ? null : $sanitized;
    }

    private function maskPhone(?string $phone): ?string
    {
        if ($phone === null) {
            return null;
        }

        $trimmed = trim($phone);
        if ($trimmed === '') {
            return null;
        }

        $length = mb_strlen($trimmed);
        if ($length <= 4) {
            return str_repeat('*', $length);
        }

        $prefixLength = min(3, $length - 4);
        $prefix = mb_substr($trimmed, 0, $prefixLength);
        $suffix = mb_substr($trimmed, -4);

        return $prefix.'****'.$suffix;
    }

    private function formatDateTime(mixed $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        if ($value instanceof DateTimeInterface) {
            return Carbon::instance($value)->toIso8601String();
        }

        try {
            return Carbon::parse((string) $value)->toIso8601String();
        } catch (Throwable) {
            return null;
        }
    }

    private function isUniqueViolation(QueryException $exception): bool
    {
        $sqlState = (string) ($exception->errorInfo[0] ?? '');
        $code = (string) $exception->getCode();

        return $sqlState === '23505'
            || $code === '23505'
            || str_contains(strtolower($exception->getMessage()), 'duplicate key');
    }

    /**
     * @param  array<string, mixed>|null  $data
     */
    private function error(int $code, string $message, ?array $data = null): ApiException
    {
        $errorCode = ErrorCode::from($code);

        return $data === null
            ? ApiException::fromCode($errorCode, $message)
            : ApiException::fromCode($errorCode, $message, $data);
    }

    private function validationError(string $field, string $message, string $rule = 'invalid'): ApiException
    {
        return $this->error(42201, $message, [
            'errors' => [
                $field => [$rule],
            ],
        ]);
    }
}
