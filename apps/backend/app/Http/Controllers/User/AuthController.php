<?php

namespace App\Http\Controllers\User;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\User\WeChatLoginRequest;
use App\Models\User;
use App\Services\WeChatAuthClient;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AuthController extends Controller
{
    public function __construct(
        private readonly WeChatAuthClient $weChatAuthClient,
    ) {}

    public function wechatLogin(WeChatLoginRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $session = $this->weChatAuthClient->codeToSession($validated['code']);

        $expiresAt = now()->addMinutes((int) config('sanctum.expiration', 10080));

        $result = DB::transaction(function () use ($validated, $session, $expiresAt): array {
            $user = User::query()
                ->where('openid', $session['openid'])
                ->lockForUpdate()
                ->first();

            if ($user !== null && $user->status !== 'active') {
                throw ApiException::fromCode(ErrorCode::ACCOUNT_DISABLED);
            }

            if ($user === null) {
                $user = User::query()->create([
                    'openid' => $session['openid'],
                    'unionid' => $session['unionid'] ?? null,
                    'nickname' => $validated['nickname'] ?? null,
                    'avatar_url' => $validated['avatar_url'] ?? null,
                    'status' => 'active',
                    'last_login_at' => now(),
                ]);
            } else {
                $updates = ['last_login_at' => now()];

                if ($session['unionid'] !== null) {
                    $updates['unionid'] = $session['unionid'];
                }
                if (array_key_exists('nickname', $validated) && $validated['nickname'] !== null) {
                    $updates['nickname'] = $validated['nickname'];
                }
                if (array_key_exists('avatar_url', $validated) && $validated['avatar_url'] !== null) {
                    $updates['avatar_url'] = $validated['avatar_url'];
                }

                $user->forceFill($updates)->save();
            }

            $newToken = $user->createToken('mini_user', ['mini_user'], $expiresAt);

            return [
                'user' => $user,
                'token' => $newToken->plainTextToken,
            ];
        });

        /** @var User $user */
        $user = $result['user'];

        return ApiResponse::success([
            'token' => $result['token'],
            'token_type' => 'Bearer',
            'expires_at' => $expiresAt->toIso8601String(),
            'user' => [
                'id' => (int) $user->id,
                'nickname' => $user->nickname,
                'identity_type' => $user->identity_type,
                'identity_type_label' => $this->identityTypeLabel($user->identity_type),
                'phone_bound' => is_string($user->phone) && $user->phone !== '',
                'status' => $user->status,
            ],
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $accessToken = $request->user('mini_user')?->currentAccessToken();

        if ($accessToken !== null) {
            $accessToken->delete();
        }

        return ApiResponse::success([
            'logged_out' => true,
        ]);
    }

    private function identityTypeLabel(?string $identityType): ?string
    {
        return match ($identityType) {
            'student' => '学生',
            'teacher' => '教师',
            'other_campus' => '校外人员',
            default => null,
        };
    }
}
