<?php

namespace App\Http\Controllers\User;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\User\BindPhoneRequest;
use App\Http\Requests\User\SendPhoneCodeRequest;
use App\Http\Requests\User\UpdateUserProfileRequest;
use App\Models\ActivityRegistration;
use App\Models\Notification;
use App\Models\ScienceArticleBrowseHistory;
use App\Models\ScienceArticleFavorite;
use App\Models\SpecimenBrowseHistory;
use App\Models\SpecimenBorrowing;
use App\Models\SpecimenFavorite;
use App\Models\User;
use App\Models\VisitReservation;
use App\Services\SmsCodeService;
use App\Support\ApiResponse;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class UserProfileController extends Controller
{
    public function __construct(
        private readonly SmsCodeService $smsCodeService,
    ) {}

    public function show(Request $request): JsonResponse
    {
        $user = $this->currentUser($request);

        return ApiResponse::success($this->formatProfile($user));
    }

    public function update(UpdateUserProfileRequest $request): JsonResponse
    {
        $user = $this->currentUser($request);
        $validated = $request->validated();

        $updated = DB::transaction(function () use ($user, $validated): User {
            $locked = User::query()->whereKey($user->id)->lockForUpdate()->first();
            if (! $locked instanceof User) {
                throw ApiException::fromCode(ErrorCode::UNAUTHENTICATED);
            }
            if ($locked->status !== 'active') {
                throw ApiException::fromCode(ErrorCode::ACCOUNT_DISABLED);
            }

            $allowed = [
                'real_name',
                'nickname',
                'avatar_url',
                'identity_type',
                'student_staff_no',
                'college',
            ];

            foreach ($allowed as $field) {
                if (array_key_exists($field, $validated)) {
                    $locked->{$field} = $validated[$field];
                }
            }

            $locked->save();

            return $locked;
        });

        return ApiResponse::success([
            'id' => (int) $updated->id,
            'real_name' => $updated->real_name,
            'identity_type' => $updated->identity_type,
            'identity_type_label' => $this->identityTypeLabel($updated->identity_type),
            'student_staff_no' => $updated->student_staff_no,
            'college' => $updated->college,
            'profile_complete' => $this->isProfileComplete($updated),
        ]);
    }

    public function sendPhoneCode(SendPhoneCodeRequest $request): JsonResponse
    {
        $user = $this->currentUser($request);
        $phone = (string) $request->validated('phone');

        $boundByOther = User::query()
            ->where('phone', $phone)
            ->where('id', '!=', (int) $user->id)
            ->exists();

        if ($boundByOther) {
            throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '该手机号已绑定其他账号');
        }

        return ApiResponse::success($this->smsCodeService->send($user, $phone));
    }

    public function bindPhone(BindPhoneRequest $request): JsonResponse
    {
        $user = $this->currentUser($request);
        $validated = $request->validated();
        $phone = (string) $validated['phone'];
        $code = (string) $validated['code'];

        $boundPhone = DB::transaction(function () use ($user, $phone, $code): string {
            $locked = User::query()->whereKey($user->id)->lockForUpdate()->first();
            if (! $locked instanceof User) {
                throw ApiException::fromCode(ErrorCode::UNAUTHENTICATED);
            }
            if ($locked->status !== 'active') {
                throw ApiException::fromCode(ErrorCode::ACCOUNT_DISABLED);
            }

            $boundByOther = User::query()
                ->where('phone', $phone)
                ->where('id', '!=', (int) $locked->id)
                ->exists();

            if ($boundByOther) {
                throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '该手机号已绑定其他账号');
            }

            $this->smsCodeService->verifyAndConsume($locked, $phone, $code);

            $locked->phone = $phone;

            try {
                $locked->save();
            } catch (QueryException $exception) {
                if ($this->isUniqueViolation($exception)) {
                    throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '该手机号已绑定其他账号');
                }
                throw $exception;
            }

            return (string) $locked->phone;
        });

        return ApiResponse::success([
            'phone' => $this->maskPhone($boundPhone),
            'phone_bound' => true,
        ]);
    }

    public function overview(Request $request): JsonResponse
    {
        $user = $this->currentUser($request);
        $userId = (int) $user->id;

        $favoriteCount = SpecimenFavorite::query()->where('user_id', $userId)->count()
            + ScienceArticleFavorite::query()->where('user_id', $userId)->count();

        $browseHistoryCount = SpecimenBrowseHistory::query()->where('user_id', $userId)->count()
            + ScienceArticleBrowseHistory::query()->where('user_id', $userId)->count();

        $activeReservationCount = VisitReservation::query()
            ->where('user_id', $userId)
            ->whereIn('status', ['pending_review', 'approved'])
            ->count();

        $activeBorrowingCount = SpecimenBorrowing::query()
            ->where('user_id', $userId)
            ->whereIn('status', ['pending_review', 'pending_lend', 'borrowed', 'partially_returned'])
            ->count();

        $activeRegistrationCount = ActivityRegistration::query()
            ->where('user_id', $userId)
            ->whereIn('status', ['pending_review', 'approved'])
            ->count();

        $unreadNotificationCount = Notification::query()
            ->where('user_id', $userId)
            ->whereNull('read_at')
            ->count();

        return ApiResponse::success([
            'favorite_count' => $favoriteCount,
            'browse_history_count' => $browseHistoryCount,
            'active_reservation_count' => $activeReservationCount,
            'active_borrowing_count' => $activeBorrowingCount,
            'active_registration_count' => $activeRegistrationCount,
            'unread_notification_count' => $unreadNotificationCount,
        ]);
    }

    private function currentUser(Request $request): User
    {
        $user = $request->user();

        if ($user instanceof User) {
            return $user;
        }

        $user = $request->user('mini_user');
        if ($user instanceof User) {
            return $user;
        }

        throw ApiException::fromCode(ErrorCode::UNAUTHENTICATED);
    }

    /**
     * @return array<string, mixed>
     */
    private function formatProfile(User $user): array
    {
        $phone = is_string($user->phone) && trim($user->phone) !== '' ? $user->phone : null;

        return [
            'id' => (int) $user->id,
            'nickname' => $user->nickname,
            'avatar_url' => $user->avatar_url,
            'real_name' => $user->real_name,
            'identity_type' => $user->identity_type,
            'identity_type_label' => $this->identityTypeLabel($user->identity_type),
            'student_staff_no' => $user->student_staff_no,
            'college' => $user->college,
            'phone' => $phone !== null ? $this->maskPhone($phone) : null,
            'phone_bound' => $phone !== null,
            'status' => $user->status,
            'profile_complete' => $this->isProfileComplete($user),
        ];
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

    private function isProfileComplete(User $user): bool
    {
        foreach (['real_name', 'identity_type', 'student_staff_no', 'college'] as $field) {
            $value = $user->{$field};
            if ($value === null || trim((string) $value) === '') {
                return false;
            }
        }

        return true;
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

    private function isUniqueViolation(QueryException $exception): bool
    {
        $sqlState = $exception->errorInfo[0] ?? null;

        return in_array($sqlState, ['23505', '23000'], true);
    }
}
