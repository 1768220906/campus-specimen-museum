<?php

namespace App\Http\Middleware;

use App\Enums\ErrorCode;
use App\Enums\PermissionCode;
use App\Exceptions\ApiException;
use App\Models\AdminUser;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RequirePermission
{
    public function handle(Request $request, Closure $next, string $permission): Response
    {
        $admin = $request->user('admin');

        if (! $admin instanceof AdminUser) {
            throw ApiException::fromCode(ErrorCode::UNAUTHENTICATED);
        }

        $permEnum = PermissionCode::tryFrom($permission);

        // Super-admin-only core permissions cannot be delegated even via role_permission
        if ($permEnum !== null && $permEnum->isSuperAdminOnly()) {
            if (! $admin->isSuperAdmin()) {
                throw ApiException::fromCode(ErrorCode::SUPER_ADMIN_ONLY);
            }

            return $next($request);
        }

        if ($admin->isSuperAdmin()) {
            return $next($request);
        }

        $effectivePermissions = $admin->getAllPermissionCodes();
        if (! in_array($permission, $effectivePermissions, true)) {
            throw ApiException::fromCode(ErrorCode::FORBIDDEN);
        }

        return $next($request);
    }
}
