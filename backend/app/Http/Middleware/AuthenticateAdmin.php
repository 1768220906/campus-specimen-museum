<?php

namespace App\Http\Middleware;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Models\AdminUser;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

/**
 * Dual-guard Sanctum middleware for Web Admin users (guard: admin).
 *
 * Strictly checks:
 * 1. Valid Bearer token exists and is not expired/revoked
 * 2. tokenable_type === AdminUser::class AND ability includes 'admin'
 * 3. AdminUser status === 'active' (disabled -> 40102)
 */
class AuthenticateAdmin
{
    public function handle(Request $request, Closure $next): Response
    {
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
        if ($accessToken->tokenable_type !== AdminUser::class || ! $accessToken->can('admin')) {
            throw ApiException::fromCode(ErrorCode::UNAUTHENTICATED);
        }

        $admin = $accessToken->tokenable;
        if (! $admin instanceof AdminUser) {
            throw ApiException::fromCode(ErrorCode::UNAUTHENTICATED);
        }

        if ($admin->status !== 'active') {
            throw ApiException::fromCode(ErrorCode::ACCOUNT_DISABLED);
        }

        $admin->withAccessToken($accessToken);
        $accessToken->forceFill(['last_used_at' => now()])->saveQuietly();

        Auth::guard('admin')->setUser($admin);
        Auth::shouldUse('admin');
        $request->setUserResolver(static fn () => $admin);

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
