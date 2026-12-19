<?php

namespace App\Http\Controllers\Admin;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Http\Requests\Admin\UpdateUserStatusRequest;
use App\Http\Requests\Admin\UserRecordsRequest;
use App\Models\ActivityRegistration;
use App\Models\AdminUser;
use App\Models\SpecimenBorrowing;
use App\Models\User;
use App\Models\VisitReservation;
use App\Services\OperationLogService;
use App\Support\ApiResponse;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Throwable;

class UserController
{
    public function __construct(
        private readonly OperationLogService $operationLogs,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'keyword' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'string', 'in:active,disabled'],
            'identity_type' => ['nullable', 'string', 'in:student,teacher,other_campus'],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1'],
        ]);

        $query = User::query();

        $keyword = trim((string) ($validated['keyword'] ?? ''));
        if ($keyword !== '') {
            $query->where(function ($builder) use ($keyword): void {
                $builder->where('real_name', 'like', "%{$keyword}%")
                    ->orWhere('phone', 'like', "%{$keyword}%")
                    ->orWhere('student_staff_no', 'like', "%{$keyword}%");
            });
        }

        if (! empty($validated['status'])) {
            $query->where('status', $validated['status']);
        }

        if (! empty($validated['identity_type'])) {
            $query->where('identity_type', $validated['identity_type']);
        }

        $page = max(1, (int) ($validated['page'] ?? 1));
        $pageSize = max(1, (int) ($validated['page_size'] ?? 20));

        $paginator = $query
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($pageSize, ['*'], 'page', $page);

        return ApiResponse::paginated($paginator, function (User $user): array {
            return [
                'id' => (int) $user->id,
                'nickname' => $user->nickname,
                'real_name' => $user->real_name,
                'identity_type' => $user->identity_type,
                'identity_type_label' => $this->identityTypeLabel($user->identity_type),
                'college' => $user->college,
                'phone' => $this->maskPhone($user->phone),
                'student_staff_no' => $user->student_staff_no,
                'status' => $user->status,
                'created_at' => $user->created_at?->toIso8601String(),
            ];
        });
    }

    public function show(string $id): JsonResponse
    {
        $user = User::query()->find((int) $id);
        if (! $user instanceof User) {
            throw ApiException::fromCode(ErrorCode::NOT_FOUND, '用户不存在');
        }

        $userId = (int) $user->id;

        $reservationCount = VisitReservation::query()->where('user_id', $userId)->count();
        $noShowCount = VisitReservation::query()
            ->where('user_id', $userId)
            ->where('arrival_result', 'no_show')
            ->count();
        $borrowingCount = SpecimenBorrowing::query()->where('user_id', $userId)->count();
        $registrationCount = ActivityRegistration::query()->where('user_id', $userId)->count();

        return ApiResponse::success([
            'id' => $userId,
            'nickname' => $user->nickname,
            'real_name' => $user->real_name,
            'identity_type' => $user->identity_type,
            'identity_type_label' => $this->identityTypeLabel($user->identity_type),
            'phone' => $this->maskPhone($user->phone),
            'student_staff_no' => $user->student_staff_no,
            'college' => $user->college,
            'status' => $user->status,
            'registered_at' => $user->created_at?->toIso8601String(),
            'stats' => [
                'reservation_count' => $reservationCount,
                'no_show_count' => $noShowCount,
                'borrowing_count' => $borrowingCount,
                'registration_count' => $registrationCount,
            ],
        ]);
    }

    public function updateStatus(UpdateUserStatusRequest $request, string $id): JsonResponse
    {
        $actor = $this->actor($request);
        $status = (string) $request->validated('status');

        $result = DB::transaction(function () use ($actor, $id, $status): array {
            $user = User::query()->whereKey((int) $id)->lockForUpdate()->first();
            if (! $user instanceof User) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '用户不存在');
            }

            $user->status = $status;
            $user->save();

            $tokensRevoked = 0;
            if ($status === 'disabled') {
                $tokensRevoked = (int) $user->tokens()->delete();
            }

            $this->operationLogs->recordBusinessOperation(
                admin: $actor,
                module: 'user',
                action: 'update_status',
                summary: $status === 'disabled' ? '禁用小程序用户' : '启用小程序用户',
                targetType: 'user',
                targetId: (int) $user->id,
                detail: [
                    'user_id' => (int) $user->id,
                    'status' => $status,
                    'tokens_revoked' => $tokensRevoked,
                ],
            );

            return [
                'id' => (int) $user->id,
                'status' => $user->status,
                'tokens_revoked' => $tokensRevoked,
            ];
        });

        return ApiResponse::success($result);
    }

    public function records(UserRecordsRequest $request, string $id): JsonResponse
    {
        $user = User::query()->find((int) $id);
        if (! $user instanceof User) {
            throw ApiException::fromCode(ErrorCode::NOT_FOUND, '用户不存在');
        }

        $userId = (int) $user->id;
        $validated = $request->validated();
        $type = (string) $validated['type'];
        $status = isset($validated['status']) && $validated['status'] !== '' ? (string) $validated['status'] : null;
        $page = max(1, (int) ($validated['page'] ?? 1));
        $pageSize = max(1, (int) ($validated['page_size'] ?? 20));

        $paginator = match ($type) {
            'reservation' => $this->reservationRecords($userId, $status, $page, $pageSize),
            'borrowing' => $this->borrowingRecords($userId, $status, $page, $pageSize),
            'activity_registration' => $this->activityRegistrationRecords($userId, $status, $page, $pageSize),
            default => throw ApiException::fromCode(ErrorCode::VALIDATION_FAILED, null, [
                'errors' => ['type' => ['不支持的档案类型']],
            ]),
        };

        $transformer = match ($type) {
            'reservation' => fn (VisitReservation $reservation): array => [
                'id' => (int) $reservation->id,
                'reservation_no' => $reservation->reservation_no,
                'visit_date' => $reservation->visit_date?->format('Y-m-d'),
                'slot_name' => $reservation->slot_name,
                'party_size' => (int) $reservation->party_size,
                'status' => $reservation->status,
            ],
            'borrowing' => fn (SpecimenBorrowing $borrowing): array => [
                'id' => (int) $borrowing->id,
                'borrowing_no' => $borrowing->borrowing_no,
                'specimen_name' => $borrowing->specimen?->name,
                'request_quantity' => (int) $borrowing->request_quantity,
                'planned_borrow_date' => $borrowing->planned_borrow_date?->format('Y-m-d'),
                'expected_return_date' => $borrowing->expected_return_date?->format('Y-m-d'),
                'status' => $borrowing->status,
            ],
            'activity_registration' => fn (ActivityRegistration $registration): array => [
                'id' => (int) $registration->id,
                'activity_id' => (int) $registration->activity_id,
                'activity_title' => $registration->activity?->title,
                'status' => $registration->status,
                'registered_at' => $registration->registered_at?->toIso8601String(),
            ],
        };

        return ApiResponse::paginated($paginator, $transformer, '获取成功', [
            'type' => $type,
        ]);
    }

    private function reservationRecords(int $userId, ?string $status, int $page, int $pageSize): LengthAwarePaginator
    {
        $query = VisitReservation::query()->where('user_id', $userId);

        if ($status !== null) {
            $query->where('status', $status);
        }

        return $query
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($pageSize, ['*'], 'page', $page);
    }

    private function borrowingRecords(int $userId, ?string $status, int $page, int $pageSize): LengthAwarePaginator
    {
        $query = SpecimenBorrowing::query()
            ->with(['specimen' => fn ($relation) => $relation->withTrashed()])
            ->where('user_id', $userId);

        if ($status !== null) {
            $query->where('status', $status);
        }

        return $query
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($pageSize, ['*'], 'page', $page);
    }

    private function activityRegistrationRecords(int $userId, ?string $status, int $page, int $pageSize): LengthAwarePaginator
    {
        $query = ActivityRegistration::query()
            ->with(['activity' => fn ($relation) => $relation->withTrashed()])
            ->where('user_id', $userId);

        if ($status !== null) {
            $query->where('status', $status);
        }

        return $query
            ->orderByDesc('registered_at')
            ->orderByDesc('id')
            ->paginate($pageSize, ['*'], 'page', $page);
    }

    private function actor(Request $request): AdminUser
    {
        $user = $request->user();
        if ($user instanceof AdminUser) {
            return $user;
        }

        try {
            $user = $request->user('admin');
        } catch (Throwable) {
            $user = null;
        }

        if ($user instanceof AdminUser) {
            return $user;
        }

        throw ApiException::fromCode(ErrorCode::UNAUTHENTICATED);
    }

    private function identityTypeLabel(?string $identityType): ?string
    {
        return match ($identityType) {
            'student' => '学生',
            'teacher' => '教师',
            'other_campus' => '其他校园人员',
            default => null,
        };
    }

    private function maskPhone(?string $phone): ?string
    {
        if ($phone === null) {
            return null;
        }

        $phone = trim($phone);
        if ($phone === '') {
            return null;
        }

        if (strlen($phone) >= 7) {
            return substr($phone, 0, 3).'****'.substr($phone, -4);
        }

        return $phone;
    }
}
