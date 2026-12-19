<?php

namespace App\Http\Controllers\Admin;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Http\Requests\Admin\AssignAdminRolesRequest;
use App\Http\Requests\Admin\CreateAdminUserRequest;
use App\Http\Requests\Admin\ResetAdminPasswordRequest;
use App\Http\Requests\Admin\UpdateAdminStatusRequest;
use App\Http\Requests\Admin\UpdateAdminUserRequest;
use App\Models\AdminUser;
use App\Services\RbacService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Throwable;

class AdminUserController
{
    public function __construct(
        private readonly RbacService $rbac,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'keyword' => ['nullable', 'string', 'max:64'],
            'status' => ['nullable', 'string', 'in:active,disabled'],
            'role_id' => ['nullable', 'integer', 'min:1'],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1'],
        ]);

        $paginator = $this->rbac->listAdminUsers($validated);

        return ApiResponse::paginated($paginator);
    }

    public function show(Request $request, string $id): JsonResponse
    {
        return ApiResponse::success($this->rbac->getAdminUser((int) $id));
    }

    public function store(CreateAdminUserRequest $request): JsonResponse
    {
        $result = $this->rbac->createAdminUser(
            $this->actor($request),
            $request->validated(),
        );

        return ApiResponse::success($result);
    }

    public function update(UpdateAdminUserRequest $request, string $id): JsonResponse
    {
        $result = $this->rbac->updateAdminUser(
            $this->actor($request),
            (int) $id,
            $request->validated(),
        );

        return ApiResponse::success($result);
    }

    public function updateStatus(UpdateAdminStatusRequest $request, string $id): JsonResponse
    {
        $result = $this->rbac->updateAdminStatus(
            $this->actor($request),
            (int) $id,
            (string) $request->validated('status'),
        );

        return ApiResponse::success($result);
    }

    public function resetPassword(ResetAdminPasswordRequest $request, string $id): JsonResponse
    {
        $result = $this->rbac->resetAdminPassword(
            $this->actor($request),
            (int) $id,
            (string) $request->validated('initial_password'),
        );

        return ApiResponse::success($result);
    }

    public function assignRoles(AssignAdminRolesRequest $request, string $id): JsonResponse
    {
        $result = $this->rbac->assignRoles(
            $this->actor($request),
            (int) $id,
            $request->validated('role_ids'),
        );

        return ApiResponse::success($result);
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
