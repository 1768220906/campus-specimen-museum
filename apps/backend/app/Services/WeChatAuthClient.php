<?php

namespace App\Services;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use Illuminate\Support\Facades\Http;
use Throwable;

class WeChatAuthClient
{
    /**
     * Exchange a Mini Program login code for the user's openid.
     *
     * @return array{openid: string, unionid: ?string}
     */
    public function codeToSession(string $code): array
    {
        if (app()->environment(['local', 'testing']) && config('museum.wechat.mock_enabled')) {
            return $this->mockSession($code);
        }

        try {
            $response = Http::acceptJson()
                ->timeout(10)
                ->get('https://api.weixin.qq.com/sns/jscode2session', [
                    'appid' => (string) config('museum.wechat.app_id'),
                    'secret' => (string) config('museum.wechat.app_secret'),
                    'js_code' => $code,
                    'grant_type' => 'authorization_code',
                ]);
        } catch (Throwable) {
            throw $this->invalidCredentialException();
        }

        $payload = $response->json();

        if (
            ! $response->successful()
            || ! is_array($payload)
            || (isset($payload['errcode']) && (int) $payload['errcode'] !== 0)
            || ! isset($payload['openid'])
            || ! is_string($payload['openid'])
            || trim($payload['openid']) === ''
        ) {
            throw $this->invalidCredentialException();
        }

        $unionid = $payload['unionid'] ?? null;
        $unionid = is_string($unionid) && trim($unionid) !== '' ? $unionid : null;

        // session_key is intentionally discarded and never persisted.
        return [
            'openid' => $payload['openid'],
            'unionid' => $unionid,
        ];
    }

    /**
     * @return array{openid: string, unionid: ?string}
     */
    private function mockSession(string $code): array
    {
        if (str_starts_with($code, 'test_openid:')) {
            $openid = substr($code, strlen('test_openid:'));

            if ($openid === '') {
                throw $this->invalidCredentialException();
            }

            return [
                'openid' => $openid,
                'unionid' => null,
            ];
        }

        return [
            'openid' => 'mock_openid_'.substr(hash('sha256', $code), 0, 24),
            'unionid' => null,
        ];
    }

    private function invalidCredentialException(): ApiException
    {
        return ApiException::fromCode(
            ErrorCode::VALIDATION_FAILED,
            ErrorCode::VALIDATION_FAILED->defaultMessage(),
            ['errors' => ['code' => ['微信登录凭证无效']]],
        );
    }
}
