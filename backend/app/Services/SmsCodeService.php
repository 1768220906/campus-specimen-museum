<?php

namespace App\Services;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Models\User;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

class SmsCodeService
{
    private const CODE_TTL_SECONDS = 300;

    private const RESEND_AFTER_SECONDS = 60;

    private const MAX_VERIFY_ATTEMPTS = 5;

    private const DEFAULT_DAILY_LIMIT = 10;

    /**
     * @return array{phone_masked: string, expires_in_seconds: int, resend_after_seconds: int, test_mode: bool}
     */
    public function send(User $user, string $phone): array
    {
        $now = now();
        $userId = (int) $user->id;

        $dailyLimit = (int) config('museum.sms.daily_limit', self::DEFAULT_DAILY_LIMIT);
        if ($dailyLimit <= 0) {
            $dailyLimit = self::DEFAULT_DAILY_LIMIT;
        }

        $dailyKey = sprintf('sms:phone:daily:%d:%s:%s', $userId, $phone, $now->format('Ymd'));
        if ((int) Cache::get($dailyKey, 0) >= $dailyLimit) {
            throw ApiException::fromCode(ErrorCode::TOO_MANY_REQUESTS, '验证码发送次数已达上限，请稍后再试');
        }

        $cooldownKey = sprintf('sms:phone:cooldown:%d:%s', $userId, $phone);
        if (! Cache::add($cooldownKey, $now->timestamp, self::RESEND_AFTER_SECONDS)) {
            throw ApiException::fromCode(ErrorCode::TOO_MANY_REQUESTS, '验证码发送过于频繁，请稍后再试');
        }

        Cache::put($dailyKey, (int) Cache::get($dailyKey, 0) + 1, 86400);

        $testMode = $this->isTestMode();
        $code = $testMode
            ? (string) config('museum.sms.mock_code')
            : str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);

        Cache::put($this->codeKey($userId, $phone), [
            'hash' => hash('sha256', $code),
            'attempts' => 0,
            'expires_at' => $now->timestamp + self::CODE_TTL_SECONDS,
        ], self::CODE_TTL_SECONDS);

        // Never write the plaintext verification code to logs.
        Log::info('SMS verification code dispatched', [
            'user_id' => $userId,
            'phone' => $this->maskPhone($phone),
            'driver' => (string) config('museum.sms.driver', 'log'),
            'test_mode' => $testMode,
        ]);

        return [
            'phone_masked' => $this->maskPhone($phone),
            'expires_in_seconds' => self::CODE_TTL_SECONDS,
            'resend_after_seconds' => self::RESEND_AFTER_SECONDS,
            'test_mode' => $testMode,
        ];
    }

    public function verifyAndConsume(User $user, string $phone, string $code): void
    {
        $userId = (int) $user->id;
        $lock = Cache::lock(sprintf('sms:phone:verify:%d:%s', $userId, $phone), 5);

        try {
            $lock->block(3, function () use ($userId, $phone, $code): void {
                $this->verifyInsideLock($userId, $phone, $code);
            });
        } catch (LockTimeoutException) {
            throw ApiException::fromCode(ErrorCode::SMS_CODE_INVALID);
        }
    }

    private function verifyInsideLock(int $userId, string $phone, string $code): void
    {
        $key = $this->codeKey($userId, $phone);
        $record = Cache::get($key);

        if (
            ! is_array($record)
            || ! isset($record['hash'], $record['expires_at'])
            || (int) $record['expires_at'] < now()->timestamp
        ) {
            Cache::forget($key);
            throw ApiException::fromCode(ErrorCode::SMS_CODE_INVALID);
        }

        $attempts = (int) ($record['attempts'] ?? 0);
        if ($attempts >= self::MAX_VERIFY_ATTEMPTS) {
            Cache::forget($key);
            throw ApiException::fromCode(ErrorCode::SMS_CODE_INVALID);
        }

        if (! hash_equals((string) $record['hash'], hash('sha256', $code))) {
            $attempts++;

            if ($attempts >= self::MAX_VERIFY_ATTEMPTS) {
                Cache::forget($key);
            } else {
                $ttl = max(1, (int) $record['expires_at'] - now()->timestamp);
                Cache::put($key, [
                    'hash' => (string) $record['hash'],
                    'attempts' => $attempts,
                    'expires_at' => (int) $record['expires_at'],
                ], $ttl);
            }

            throw ApiException::fromCode(ErrorCode::SMS_CODE_INVALID);
        }

        Cache::forget($key);
    }

    private function isTestMode(): bool
    {
        if (! app()->environment(['local', 'testing'])) {
            return false;
        }

        $mockCode = config('museum.sms.mock_code');

        return $mockCode !== null && trim((string) $mockCode) !== '';
    }

    private function codeKey(int $userId, string $phone): string
    {
        return sprintf('sms:phone:code:%d:%s', $userId, $phone);
    }

    private function maskPhone(string $phone): string
    {
        if (strlen($phone) >= 7) {
            return substr($phone, 0, 3).'****'.substr($phone, -4);
        }

        return $phone;
    }
}
