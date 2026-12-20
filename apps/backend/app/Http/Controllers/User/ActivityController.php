<?php

namespace App\Http\Controllers\User;

use App\Http\Controllers\Controller;
use App\Services\ActivityService;
use App\Services\IdempotencyService;
use DateTimeInterface;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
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
        private readonly IdempotencyService $idempotencyService,
    ) {}

    /**
     * U-ACT-01: Published activity list.
     */
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'category' => ['sometimes', 'nullable', 'string', Rule::in(self::CATEGORIES)],
            'keyword' => ['sometimes', 'nullable', 'string', 'max:100'],
            'display_status' => ['sometimes', 'nullable', 'string', Rule::in(self::DISPLAY_STATUSES)],
            'page' => ['sometimes', 'integer', 'min:1'],
            'page_size' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ], [
            'category.in' => '不支持的活动分类',
            'keyword.max' => '关键词长度不能超过100',
            'display_status.in' => '不支持的活动展示状态',
        ]);

        $paginator = $this->activityService->listPublishedActivities($validated);
        $data = $this->paginatedData($paginator);
        foreach ($data['items'] as &$item) {
            if (is_array($item) && array_key_exists('cover_url', $item)) {
                $item['cover_url'] = $this->fileUrl(
                    is_string($item['cover_url']) ? $item['cover_url'] : null,
                );
            }
        }
        unset($item);

        return $this->success($data);
    }

    /**
     * U-ACT-02: Published activity detail with optional current-user registration state.
     */
    public function show(Request $request): JsonResponse
    {
        $activityId = (int) $request->route('id');
        $user = $request->user();

        $data = $this->activityService->getPublishedActivity($activityId, $user);
        $data['is_registered'] = $data['my_registration'] !== null;
        if (array_key_exists('cover_url', $data)) {
            $data['cover_url'] = $this->fileUrl(
                is_string($data['cover_url']) ? $data['cover_url'] : null,
            );
        }

        return $this->success($data);
    }

    /**
     * U-ACT-03: Submit an activity registration (idempotent).
     */
    public function register(Request $request): JsonResponse
    {
        $user = $request->user();
        $activityId = (int) $request->route('id');

        return $this->idempotencyService->execute(
            $request,
            'user',
            (int) $user->id,
            function () use ($user, $activityId): JsonResponse {
                $registration = $this->activityService->register($user, $activityId);
                $status = (string) $registration->status;

                return $this->success([
                    'id' => (int) $registration->id,
                    'activity_id' => (int) $registration->activity_id,
                    'status' => $status,
                    'status_label' => (string) $registration->getAttribute('status_label'),
                    'registered_at' => $this->toIso8601($registration->getAttribute('registered_at')),
                    'occupied_count' => (int) $registration->getAttribute('occupied_count'),
                    'remaining_count' => (int) $registration->getAttribute('remaining_count'),
                ]);
            },
        );
    }

    /**
     * U-ACT-04: Current user's activity registrations.
     */
    public function myRegistrations(Request $request): JsonResponse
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
            'page' => ['sometimes', 'integer', 'min:1'],
            'page_size' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'sort_order' => ['sometimes', 'nullable', 'string', Rule::in(['asc', 'desc'])],
        ], [
            'sort_order.in' => '不支持的排序方向',
        ]);

        $paginator = $this->activityService->listMyRegistrations($request->user(), $validated);

        return $this->success($this->paginatedData($paginator));
    }

    /**
     * U-ACT-05: Current user's registration detail (ownership enforced by service).
     */
    public function myRegistrationDetail(Request $request): JsonResponse
    {
        $data = $this->activityService->getMyRegistration(
            $request->user(),
            (int) $request->route('id'),
        );

        return $this->success($data);
    }

    /**
     * U-ACT-06: Cancel current user's registration (ownership enforced by service).
     */
    public function cancelRegistration(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'cancel_reason' => ['sometimes', 'nullable', 'string', 'max:500'],
        ], [
            'cancel_reason.max' => '取消原因长度不能超过500',
        ]);

        $registration = $this->activityService->cancelByUser(
            $request->user(),
            (int) $request->route('id'),
            $validated['cancel_reason'] ?? null,
        );

        $status = (string) $registration->status;

        return $this->success([
            'id' => (int) $registration->id,
            'status' => $status,
            'status_label' => (string) $registration->getAttribute('status_label'),
            'cancelled_at' => $this->toIso8601($registration->getAttribute('cancelled_at')),
            'quota_released' => (bool) $registration->getAttribute('quota_released'),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function paginatedData(LengthAwarePaginator $paginator): array
    {
        return [
            'items' => $paginator->items(),
            'pagination' => [
                'page' => $paginator->currentPage(),
                'page_size' => $paginator->perPage(),
                'total' => $paginator->total(),
                'total_pages' => $paginator->lastPage(),
                'has_more' => $paginator->hasMorePages(),
            ],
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

    private function fileUrl(?string $path): ?string
    {
        if ($path === null || trim($path) === '') {
            return null;
        }

        if (str_starts_with($path, 'http://') || str_starts_with($path, 'https://') || str_starts_with($path, '/')) {
            return $path;
        }

        return Storage::disk((string) config('museum.public_disk', 'public'))->url($path);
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
