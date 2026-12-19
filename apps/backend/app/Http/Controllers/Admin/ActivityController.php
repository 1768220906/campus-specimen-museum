<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Services\ActivityService;
use DateTimeInterface;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use Throwable;

class ActivityController extends Controller
{
    /** @var list<string> */
    private const CATEGORIES = [
        'specimen_making',
        'lecture',
        'campus_tour',
        'other',
    ];

    /** @var list<string> */
    private const DISPLAY_STATUSES = [
        'not_started',
        'registration_open',
        'registration_closed',
        'ongoing',
        'ended',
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

    public function __construct(
        private readonly ActivityService $activityService,
    ) {}

    /**
     * A-ACT-01: Admin activity list.
     */
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'keyword' => ['sometimes', 'nullable', 'string', 'max:100'],
            'category' => ['sometimes', 'nullable', 'string', Rule::in(self::CATEGORIES)],
            'publish_status' => ['sometimes', 'nullable', 'string', Rule::in(self::PUBLISH_STATUSES)],
            'display_status' => ['sometimes', 'nullable', 'string', Rule::in(self::DISPLAY_STATUSES)],
            'page' => ['sometimes', 'integer', 'min:1'],
            'page_size' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ], [
            'keyword.max' => '关键词长度不能超过100',
            'category.in' => '不支持的活动分类',
            'publish_status.in' => '不支持的发布状态',
            'display_status.in' => '不支持的活动展示状态',
        ]);

        $paginator = $this->activityService->listActivities($validated);

        return $this->success($this->paginatedData($paginator));
    }

    /**
     * A-ACT-02: Admin activity detail.
     */
    public function show(Request $request): JsonResponse
    {
        $data = $this->activityService->getActivity((int) $request->route('id'));

        return $this->success($data);
    }

    /**
     * A-ACT-03: Create an activity.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'category' => ['required', 'string', Rule::in(self::CATEGORIES)],
            'cover_image_path' => ['sometimes', 'nullable', 'string', 'max:500'],
            'intro' => ['sometimes', 'nullable', 'string'],
            'notice' => ['sometimes', 'nullable', 'string'],
            'start_at' => ['required', 'date'],
            'end_at' => ['required', 'date', 'after:start_at'],
            'location' => ['required', 'string', 'max:255'],
            'registration_start_at' => ['required', 'date'],
            'registration_end_at' => ['required', 'date', 'after:registration_start_at', 'before_or_equal:start_at'],
            'capacity' => ['required', 'integer', 'min:1'],
            'requires_review' => ['sometimes', 'nullable', 'boolean'],
            'speaker' => ['sometimes', 'nullable', 'string', 'max:255'],
            'publish_status' => ['sometimes', 'nullable', 'string', Rule::in(self::PUBLISH_STATUSES)],
        ], [
            'category.in' => '不支持的活动分类',
            'end_at.after' => '时间或容量规则不合法',
            'registration_end_at.after' => '时间或容量规则不合法',
            'registration_end_at.before_or_equal' => '时间或容量规则不合法',
            'capacity.min' => '时间或容量规则不合法',
            'publish_status.in' => '不支持的发布状态',
        ]);

        $data = $this->activityService->createActivity($request->user(), $validated);

        return $this->success($data);
    }

    /**
     * A-ACT-04: Update an activity.
     */
    public function update(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:255'],
            'category' => ['sometimes', 'required', 'string', Rule::in(self::CATEGORIES)],
            'cover_image_path' => ['sometimes', 'nullable', 'string', 'max:500'],
            'intro' => ['sometimes', 'nullable', 'string'],
            'notice' => ['sometimes', 'nullable', 'string'],
            'start_at' => ['sometimes', 'required', 'date'],
            'end_at' => ['sometimes', 'required', 'date'],
            'location' => ['sometimes', 'required', 'string', 'max:255'],
            'registration_start_at' => ['sometimes', 'required', 'date'],
            'registration_end_at' => ['sometimes', 'required', 'date'],
            'capacity' => ['sometimes', 'required', 'integer', 'min:1'],
            'requires_review' => ['sometimes', 'required', 'boolean'],
            'speaker' => ['sometimes', 'nullable', 'string', 'max:255'],
            'publish_status' => ['prohibited'],
        ], [
            'category.in' => '不支持的活动分类',
            'publish_status.prohibited' => '发布状态请通过状态修改接口调整',
            'capacity.min' => '时间或容量规则不合法',
        ]);

        $data = $this->activityService->updateActivity(
            $request->user(),
            (int) $request->route('id'),
            $validated,
        );

        return $this->success($data);
    }

    /**
     * A-ACT-05: Update activity publish status.
     */
    public function updateStatus(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'publish_status' => ['required', 'string', Rule::in(self::PUBLISH_STATUSES)],
        ], [
            'publish_status.in' => '不支持的发布状态',
        ]);

        $data = $this->activityService->updateActivityStatus(
            $request->user(),
            (int) $request->route('id'),
            (string) $validated['publish_status'],
        );

        return $this->success($data);
    }

    /**
     * A-ACT-06: Soft delete an activity.
     */
    public function destroy(Request $request): JsonResponse
    {
        $data = $this->activityService->deleteActivity(
            $request->user(),
            (int) $request->route('id'),
        );

        return $this->success($data);
    }

    /**
     * A-ACT-07: Admin activity registration roster and summary.
     */
    public function registrations(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'status' => [
                'sometimes',
                'nullable',
                'string',
                function (string $attribute, mixed $value, \Closure $fail): void {
                    foreach (explode(',', (string) $value) as $status) {
                        $status = trim($status);
                        if ($status !== '' && ! in_array($status, self::REGISTRATION_STATUSES, true)) {
                            $fail('不支持的报名状态');

                            return;
                        }
                    }
                },
            ],
            'keyword' => ['sometimes', 'nullable', 'string', 'max:100'],
            'page' => ['sometimes', 'integer', 'min:1'],
            'page_size' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ], [
            'keyword.max' => '关键词长度不能超过100',
        ]);

        $result = $this->activityService->listActivityRegistrations(
            (int) $request->route('id'),
            $validated,
        );

        $paginator = $result['paginator'];

        return $this->success([
            'summary' => $result['summary'],
            'items' => $paginator->items(),
            'pagination' => $this->paginationData($paginator),
        ]);
    }

    /**
     * A-ACT-08: Approve a pending registration.
     */
    public function approve(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'review_note' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ], [
            'review_note.max' => '审核意见长度不能超过1000',
        ]);

        $registration = $this->activityService->approve(
            $request->user(),
            (int) $request->route('id'),
            $validated['review_note'] ?? null,
        );

        $status = (string) $registration->status;

        return $this->success([
            'id' => (int) $registration->id,
            'status' => $status,
            'status_label' => (string) $registration->getAttribute('status_label'),
            'occupied_count' => (int) $registration->getAttribute('occupied_count'),
        ]);
    }

    /**
     * A-ACT-09: Reject a pending registration.
     */
    public function reject(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'review_note' => ['required', 'string', 'max:1000'],
        ], [
            'review_note.required' => '拒绝原因必填',
            'review_note.max' => '拒绝原因长度不能超过1000',
        ]);

        $registration = $this->activityService->reject(
            $request->user(),
            (int) $request->route('id'),
            (string) $validated['review_note'],
        );

        $status = (string) $registration->status;

        return $this->success([
            'id' => (int) $registration->id,
            'status' => $status,
            'status_label' => (string) $registration->getAttribute('status_label'),
            'occupied_count' => (int) $registration->getAttribute('occupied_count'),
            'quota_released' => (bool) $registration->getAttribute('quota_released'),
        ]);
    }

    /**
     * A-ACT-10: Admin cancel a registration.
     */
    public function cancelRegistration(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'cancel_reason' => ['required', 'string', 'max:1000'],
        ], [
            'cancel_reason.required' => '取消原因必填',
            'cancel_reason.max' => '取消原因长度不能超过1000',
        ]);

        $registration = $this->activityService->cancelByAdmin(
            $request->user(),
            (int) $request->route('id'),
            (string) $validated['cancel_reason'],
        );

        $status = (string) $registration->status;

        return $this->success([
            'id' => (int) $registration->id,
            'status' => $status,
            'status_label' => (string) $registration->getAttribute('status_label'),
            'quota_released' => (bool) $registration->getAttribute('quota_released'),
        ]);
    }

    /**
     * A-ACT-11: Record attendance result.
     */
    public function recordAttendance(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'result' => ['required', 'string', Rule::in(['attended', 'no_show'])],
            'attendance_note' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ], [
            'result.in' => '到场结果仅支持 attended 或 no_show',
            'attendance_note.max' => '到场备注长度不能超过1000',
        ]);

        $registration = $this->activityService->recordAttendance(
            $request->user(),
            (int) $request->route('id'),
            (string) $validated['result'],
            $validated['attendance_note'] ?? null,
        );

        $status = (string) $registration->status;

        return $this->success([
            'id' => (int) $registration->id,
            'status' => $status,
            'status_label' => (string) $registration->getAttribute('status_label'),
            'attendance_recorded_at' => $this->toIso8601($registration->getAttribute('attendance_recorded_at')),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function paginatedData(LengthAwarePaginator $paginator): array
    {
        return [
            'items' => $paginator->items(),
            'pagination' => $this->paginationData($paginator),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function paginationData(LengthAwarePaginator $paginator): array
    {
        return [
            'page' => $paginator->currentPage(),
            'page_size' => $paginator->perPage(),
            'total' => $paginator->total(),
            'total_pages' => $paginator->lastPage(),
            'has_more' => $paginator->hasMorePages(),
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function success(array $data, string $message = '获取成功'): JsonResponse
    {
        return response()->json([
            'code' => 200,
            'message' => $message,
            'data' => $data,
        ]);
    }

    private function toIso8601(mixed $value): ?string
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
}
