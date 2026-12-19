<?php

namespace App\Http\Controllers\Admin;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Http\Requests\Admin\UpdateRolePermissionsRequest;
use App\Models\AdminUser;
use App\Services\RbacService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Throwable;

class RolePermissionController
{
    public function __construct(
        private readonly RbacService $rbac,
    ) {}

    public function roles(Request $request): JsonResponse
    {
        return ApiResponse::success($this->rbac->listRoles());
    }

    public function showRole(Request $request, string $id): JsonResponse
    {
        return ApiResponse::success($this->rbac->getRole((int) $id));
    }

    public function updateRolePermissions(UpdateRolePermissionsRequest $request, string $id): JsonResponse
    {
        $result = $this->rbac->updateRolePermissions(
            $this->actor($request),
            (int) $id,
            $request->validated('permission_ids'),
        );

        return ApiResponse::success($result);
    }

    public function permissions(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'module' => ['nullable', 'string', 'max:64'],
            'permission_type' => ['nullable', 'string', 'in:menu,action'],
        ]);

        return ApiResponse::success([
            'items' => $this->rbac->listPermissions($validated),
        ]);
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
}
