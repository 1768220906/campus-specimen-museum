<?php

namespace App\Http\Middleware;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

/**
 * Dual-guard Sanctum middleware for Mini Program users (guard: mini_user).
 *
 * Modes:
 * - required (default): missing/invalid/expired/revoked token -> 40101; disabled user -> 40102
 * - optional: no Authorization header -> guest context; ANY Authorization header present
 *   MUST be validated strictly (invalid token -> 40101, NEVER downgraded to guest).
 */
class AuthenticateMiniUser
{
    public function handle(Request $request, Closure $next, string $mode = 'required'): Response
    {
        $rawAuthHeader = $request->header('Authorization');
        $hasAuthHeader = $rawAuthHeader !== null && trim($rawAuthHeader) !== '';

        if (! $hasAuthHeader) {
            if ($mode === 'optional') {
                return $next($request);
            }

            throw ApiException::fromCode(ErrorCode::UNAUTHENTICATED);
        }

        $plainTextToken = $request->bearerToken();
        if (! is_string($plainTextToken) || trim($plainTextToken) === '') {
            throw ApiException::fromCode(ErrorCode::UNAUTHENTICATED);
        }

        $accessToken = PersonalAccessToken::findToken($plainTextToken);
        if (! $accessToken instanceof PersonalAccessToken) {
            throw ApiException::fromCode(ErrorCode::UNAUTHENTICATED);
        }

        if ($this->isExpired($accessToken)) {
            throw ApiException::fromCode(ErrorCode::UNAUTHENTICATED);
        }

        // Strict tokenable_type + ability isolation
        if ($accessToken->tokenable_type !== User::class || ! $accessToken->can('mini_user')) {
            throw ApiException::fromCode(ErrorCode::UNAUTHENTICATED);
        }

        $user = $accessToken->tokenable;
        if (! $user instanceof User) {
            throw ApiException::fromCode(ErrorCode::UNAUTHENTICATED);
        }

        if ($user->status !== 'active') {
            throw ApiException::fromCode(ErrorCode::ACCOUNT_DISABLED);
        }

        $user->withAccessToken($accessToken);
        $accessToken->forceFill(['last_used_at' => now()])->saveQuietly();

        Auth::guard('mini_user')->setUser($user);
        Auth::shouldUse('mini_user');
        $request->setUserResolver(static fn () => $user);

        return $next($request);
    }

    private function isExpired(PersonalAccessToken $token): bool
    {
        if ($token->expires_at !== null && $token->expires_at->isPast()) {
            return true;
        }

        $expirationMinutes = config('sanctum.expiration');
        if (is_numeric($expirationMinutes) && (int) $expirationMinutes > 0 && $token->created_at !== null) {
            return $token->created_at->lte(now()->subMinutes((int) $expirationMinutes));
        }

        return false;
    }
}
