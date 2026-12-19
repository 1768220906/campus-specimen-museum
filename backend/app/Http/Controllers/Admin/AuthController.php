<?php

namespace App\Http\Controllers\Admin;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AdminLoginRequest;
use App\Http\Requests\Admin\ChangePasswordRequest;
use App\Models\AdminUser;
use App\Models\Role;
use App\Services\OperationLogService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\PersonalAccessToken;

class AuthController extends Controller
{
    public function __construct(
        private readonly OperationLogService $operationLogService,
    ) {}

    public function login(AdminLoginRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $username = $validated['username'];
        $password = $validated['password'];

        $admin = AdminUser::query()->where('username', $username)->first();
        $passwordMatches = $admin !== null && Hash::check($password, $admin->password_hash);

        if ($admin === null || ! $passwordMatches || $admin->status !== 'active') {
            $this->operationLogService->recordLoginFailed($username, $admin, $request);

            throw ApiException::fromCode(ErrorCode::ADMIN_LOGIN_FAILED);
        }

        $expiresAt = now()->addMinutes((int) config('sanctum.expiration', 10080));

        $token = DB::transaction(function () use ($admin, $request, $expiresAt): string {
            $admin->forceFill(['last_login_at' => now()])->save();

            $newToken = $admin->createToken('admin', ['admin'], $expiresAt);

            $this->operationLogService->recordLoginSuccess($admin, $request);

            return $newToken->plainTextToken;
        });

        $roles = $this->loadRoles($admin);

        return ApiResponse::success([
            'token' => $token,
            'token_type' => 'Bearer',
            'expires_at' => $expiresAt->toIso8601String(),
            'admin' => [
                'id' => (int) $admin->id,
                'name' => $admin->name,
                'username' => $admin->username,
                'must_change_password' => (bool) $admin->must_change_password,
            ],
            'roles' => $roles->map(static fn (Role $role): array => [
                'id' => (int) $role->id,
                'code' => $role->code,
                'name' => $role->name,
            ])->values()->all(),
            'permissions' => $admin->getAllPermissionCodes(),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $admin = $request->user('admin');

        if (! $admin instanceof AdminUser) {
            throw ApiException::fromCode(ErrorCode::UNAUTHENTICATED);
        }

        $accessToken = $admin->currentAccessToken();

        DB::transaction(function () use ($admin, $accessToken, $request): void {
            if ($accessToken instanceof PersonalAccessToken) {
                $accessToken->delete();
            }

            $this->operationLogService->recordLogout($admin, $request);
        });

        return ApiResponse::success([
            'logged_out' => true,
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        $admin = $request->user('admin');

        if (! $admin instanceof AdminUser) {
            throw ApiException::fromCode(ErrorCode::UNAUTHENTICATED);
        }

        return ApiResponse::success([
            'id' => (int) $admin->id,
            'username' => $admin->username,
            'name' => $admin->name,
            'phone' => $this->maskPhone($admin->phone),
            'status' => $admin->status,
            'must_change_password' => (bool) $admin->must_change_password,
            'roles' => $this->loadRoles($admin)->map(static fn (Role $role): array => [
                'code' => $role->code,
                'name' => $role->name,
            ])->values()->all(),
            'permissions' => $admin->getAllPermissionCodes(),
        ]);
    }

    public function changePassword(ChangePasswordRequest $request): JsonResponse
    {
        $admin = $request->user('admin');

        if (! $admin instanceof AdminUser) {
            throw ApiException::fromCode(ErrorCode::UNAUTHENTICATED);
        }

        $validated = $request->validated();

        if (! Hash::check($validated['current_password'], $admin->password_hash)) {
            throw ApiException::fromCode(
                ErrorCode::VALIDATION_FAILED,
                ErrorCode::VALIDATION_FAILED->defaultMessage(),
                ['errors' => ['current_password' => ['原密码错误']]],
            );
        }

        $newPasswordHash = Hash::make($validated['new_password']);
        $currentAccessToken = $admin->currentAccessToken();
        $revokedCount = 0;

        DB::transaction(function () use ($admin, $newPasswordHash, $currentAccessToken, $request, &$revokedCount): void {
            $admin->forceFill([
                'password_hash' => $newPasswordHash,
                'must_change_password' => false,
            ])->save();

            $tokensQuery = $admin->tokens();

            if ($currentAccessToken instanceof PersonalAccessToken) {
                $tokensQuery->whereKeyNot($currentAccessToken->getKey());
            }

            $revokedCount = $tokensQuery->delete();

            $this->operationLogService->recordBusinessOperation(
                admin: $admin,
                module: 'auth',
                action: 'change_password',
                summary: '修改当前管理员密码',
                targetType: 'admin_user',
                targetId: (int) $admin->id,
                detail: ['other_tokens_revoked' => $revokedCount],
                request: $request,
            );
        });

        return ApiResponse::success([
            'password_changed' => true,
            'other_tokens_revoked' => $revokedCount,
        ]);
    }

    /**
     * @return \Illuminate\Database\Eloquent\Collection<int, Role>
     */
    private function loadRoles(AdminUser $admin)
    {
        return $admin->roles()
            ->orderBy('roles.sort_order')
            ->orderBy('roles.id')
            ->get();
    }

    private function maskPhone(?string $phone): ?string
    {
        if ($phone === null || $phone === '') {
            return null;
        }

        $length = strlen($phone);

        if ($length <= 4) {
            return str_repeat('*', $length);
        }

        $prefixLength = min(3, $length - 4);

        return substr($phone, 0, $prefixLength).'****'.substr($phone, -4);
    }
}
