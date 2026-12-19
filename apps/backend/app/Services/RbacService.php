<?php

namespace App\Services;

use App\Enums\ErrorCode;
use App\Enums\PermissionCode;
use App\Enums\RoleCode;
use App\Exceptions\ApiException;
use App\Models\AdminUser;
use App\Models\AdminUserRole;
use App\Models\Permission;
use App\Models\Role;
use App\Models\RolePermission;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class RbacService
{
    public function __construct(
        private readonly OperationLogService $operationLogs,
    ) {}

    public function listAdminUsers(array $filters): LengthAwarePaginator
    {
        $query = AdminUser::query()->with([
            'roles' => fn ($relation) => $relation->orderBy('roles.id'),
        ]);

        $keyword = trim((string) ($filters['keyword'] ?? ''));
        if ($keyword !== '') {
            $query->where(function ($builder) use ($keyword): void {
                $builder->where('name', 'like', "%{$keyword}%")
                    ->orWhere('username', 'like', "%{$keyword}%");
            });
        }

        if (! empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (! empty($filters['role_id'])) {
            $roleId = (int) $filters['role_id'];
            $query->whereHas('roles', fn ($relation) => $relation->where('roles.id', $roleId));
        }

        $page = max(1, (int) ($filters['page'] ?? 1));
        $pageSize = max(1, (int) ($filters['page_size'] ?? 20));

        $paginator = $query->orderBy('admin_users.id')->paginate($pageSize, ['*'], 'page', $page);

        $paginator->getCollection()->transform(
            fn (AdminUser $admin): array => $this->formatAdminListItem($admin),
        );

        return $paginator;
    }

    public function getAdminUser(int $id): array
    {
        $admin = AdminUser::query()
            ->with(['roles' => fn ($relation) => $relation->orderBy('roles.id')])
            ->find($id);

        if (! $admin) {
            throw ApiException::fromCode(ErrorCode::NOT_FOUND, '管理员不存在');
        }

        return $this->formatAdminDetail($admin);
    }

    public function createAdminUser(AdminUser $actor, array $data): array
    {
        $this->assertActorIsActiveSuperAdmin($actor);

        return DB::transaction(function () use ($actor, $data): array {
            $superRole = $this->lockSuperAdminRole();

            $roleIds = $this->normalizeIds($data['role_ids'] ?? []);
            if ($roleIds === []) {
                throw $this->validationError('role_ids', '至少需要选择一个角色');
            }

            $roles = $this->lockRoles($roleIds, $superRole);
            foreach ($roleIds as $roleId) {
                if (! isset($roles[$roleId])) {
                    throw $this->validationError('role_ids', '包含不存在的角色');
                }
                if (! in_array($roles[$roleId]->code, RoleCode::values(), true)) {
                    throw $this->validationError('role_ids', '包含非固定角色');
                }
            }

            $username = trim((string) $data['username']);
            if (AdminUser::query()->where('username', $username)->exists()) {
                throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '用户名已存在');
            }

            try {
                $admin = AdminUser::query()->create([
                    'username' => $username,
                    'name' => $data['name'],
                    'password_hash' => Hash::make((string) $data['password']),
                    'phone' => $data['phone'] ?? null,
                    'status' => 'active',
                    'must_change_password' => true,
                ]);
            } catch (QueryException $exception) {
                if ($this->isUniqueViolation($exception)) {
                    throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '用户名已存在');
                }
                throw $exception;
            }

            foreach ($roleIds as $roleId) {
                AdminUserRole::query()->create([
                    'admin_user_id' => (int) $admin->id,
                    'role_id' => $roleId,
                ]);
            }

            $this->assertActiveSuperAdminExists();

            $this->operationLogs->recordBusinessOperation(
                admin: $actor,
                module: 'admin_user',
                action: 'create',
                summary: '创建后台管理员',
                targetType: 'admin_user',
                targetId: (int) $admin->id,
                detail: [
                    'username' => $admin->username,
                    'name' => $admin->name,
                    'role_ids' => $roleIds,
                ],
            );

            return [
                'id' => (int) $admin->id,
                'username' => $admin->username,
                'name' => $admin->name,
                'status' => $admin->status,
                'must_change_password' => (bool) $admin->must_change_password,
                'role_ids' => $roleIds,
            ];
        });
    }

    public function updateAdminUser(AdminUser $actor, int $id, array $data): array
    {
        return DB::transaction(function () use ($actor, $id, $data): array {
            $admin = AdminUser::query()->whereKey($id)->lockForUpdate()->first();
            if (! $admin) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '管理员不存在');
            }

            $changes = [];
            foreach (['username', 'name', 'phone'] as $field) {
                if (! array_key_exists($field, $data)) {
                    continue;
                }

                $value = $data[$field];
                if ($field === 'username') {
                    $value = trim((string) $value);
                    if ($value === '') {
                        throw $this->validationError('username', '账号不能为空');
                    }
                    $duplicate = AdminUser::query()
                        ->where('username', $value)
                        ->where('admin_users.id', '!=', (int) $admin->id)
                        ->exists();
                    if ($duplicate) {
                        throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '用户名已存在');
                    }
                }

                $oldValue = $admin->{$field};
                if ((string) ($oldValue ?? '') !== (string) ($value ?? '')) {
                    $changes[$field] = ['from' => $oldValue, 'to' => $value];
                }
                $admin->{$field} = $value;
            }

            try {
                $admin->save();
            } catch (QueryException $exception) {
                if ($this->isUniqueViolation($exception)) {
                    throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '用户名已存在');
                }
                throw $exception;
            }

            $this->operationLogs->recordBusinessOperation(
                admin: $actor,
                module: 'admin_user',
                action: 'update',
                summary: '修改后台管理员资料',
                targetType: 'admin_user',
                targetId: (int) $admin->id,
                detail: [
                    'admin_user_id' => (int) $admin->id,
                    'changes' => $changes,
                ],
            );

            return [
                'id' => (int) $admin->id,
                'username' => $admin->username,
                'name' => $admin->name,
                'phone' => $this->maskPhone($admin->phone),
            ];
        });
    }

    public function updateAdminStatus(AdminUser $actor, int $id, string $status): array
    {
        return DB::transaction(function () use ($actor, $id, $status): array {
            $superRole = $this->lockSuperAdminRole();

            $targetRoleIds = DB::table('admin_user_roles')
                ->where('admin_user_id', $id)
                ->pluck('role_id')
                ->map(fn ($value): int => (int) $value)
                ->all();
            $this->lockRoles($targetRoleIds, $superRole);

            $target = AdminUser::query()->whereKey($id)->lockForUpdate()->first();
            if (! $target) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '管理员不存在');
            }

            $target->status = $status;
            $target->save();

            $tokensRevoked = 0;
            if ($status === 'disabled') {
                $tokensRevoked = (int) $target->tokens()->delete();
            }

            $this->assertActiveSuperAdminExists('必须至少保留一名有效超级管理员');

            $this->operationLogs->recordBusinessOperation(
                admin: $actor,
                module: 'admin_user',
                action: 'update_status',
                summary: $status === 'disabled' ? '停用后台管理员' : '启用后台管理员',
                targetType: 'admin_user',
                targetId: (int) $target->id,
                detail: [
                    'admin_user_id' => (int) $target->id,
                    'status' => $status,
                    'tokens_revoked' => $tokensRevoked,
                ],
            );

            return [
                'id' => (int) $target->id,
                'status' => $target->status,
                'tokens_revoked' => $tokensRevoked,
            ];
        });
    }

    public function resetAdminPassword(AdminUser $actor, int $id, string $initialPassword): array
    {
        return DB::transaction(function () use ($actor, $id, $initialPassword): array {
            $superRole = $this->lockSuperAdminRole();

            $targetRoleIds = DB::table('admin_user_roles')
                ->where('admin_user_id', $id)
                ->pluck('role_id')
                ->map(fn ($value): int => (int) $value)
                ->all();
            $this->lockRoles($targetRoleIds, $superRole);

            $target = AdminUser::query()->whereKey($id)->lockForUpdate()->first();
            if (! $target) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '管理员不存在');
            }

            if (in_array((int) $superRole->id, $targetRoleIds, true)) {
                $this->assertActorIsActiveSuperAdmin($actor, '无权重置该账号密码');
            }

            $target->password_hash = Hash::make($initialPassword);
            $target->must_change_password = true;
            $target->save();

            $tokensRevoked = (int) $target->tokens()->delete();

            $this->assertActiveSuperAdminExists();

            $this->operationLogs->recordBusinessOperation(
                admin: $actor,
                module: 'admin_user',
                action: 'reset_password',
                summary: '重置后台管理员密码',
                targetType: 'admin_user',
                targetId: (int) $target->id,
                detail: [
                    'admin_user_id' => (int) $target->id,
                    'tokens_revoked' => $tokensRevoked,
                ],
            );

            return [
                'id' => (int) $target->id,
                'must_change_password' => true,
                'tokens_revoked' => $tokensRevoked,
            ];
        });
    }

    public function assignRoles(AdminUser $actor, int $id, array $roleIds): array
    {
        return DB::transaction(function () use ($actor, $id, $roleIds): array {
            $superRole = $this->lockSuperAdminRole();

            $normalized = $this->normalizeIds($roleIds);
            if ($normalized === []) {
                throw $this->validationError('role_ids', '至少需要选择一个角色');
            }

            $oldRoleIds = DB::table('admin_user_roles')
                ->where('admin_user_id', $id)
                ->pluck('role_id')
                ->map(fn ($value): int => (int) $value)
                ->all();

            $lockedRoles = $this->lockRoles(
                array_values(array_unique(array_merge($oldRoleIds, $normalized))),
                $superRole,
            );

            foreach ($normalized as $roleId) {
                if (! isset($lockedRoles[$roleId])) {
                    throw $this->validationError('role_ids', '包含不存在的角色');
                }
                if (! in_array($lockedRoles[$roleId]->code, RoleCode::values(), true)) {
                    throw $this->validationError('role_ids', '包含非固定角色');
                }
            }

            $target = AdminUser::query()->whereKey($id)->lockForUpdate()->first();
            if (! $target) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '管理员不存在');
            }

            AdminUserRole::query()->where('admin_user_id', (int) $target->id)->delete();
            foreach ($normalized as $roleId) {
                AdminUserRole::query()->create([
                    'admin_user_id' => (int) $target->id,
                    'role_id' => $roleId,
                ]);
            }

            $this->assertActiveSuperAdminExists('该调整会使系统失去有效超级管理员');

            $this->operationLogs->recordBusinessOperation(
                admin: $actor,
                module: 'admin_user',
                action: 'assign_roles',
                summary: '调整后台管理员角色',
                targetType: 'admin_user',
                targetId: (int) $target->id,
                detail: [
                    'admin_user_id' => (int) $target->id,
                    'old_role_ids' => $oldRoleIds,
                    'role_ids' => $normalized,
                ],
            );

            $rolesPayload = [];
            foreach ($normalized as $roleId) {
                $role = $lockedRoles[$roleId];
                $rolesPayload[] = [
                    'id' => (int) $role->id,
                    'code' => $role->code,
                    'name' => $role->name,
                ];
            }

            return [
                'admin_user_id' => (int) $target->id,
                'role_ids' => $normalized,
                'roles' => $rolesPayload,
            ];
        });
    }

    public function listRoles(): array
    {
        $totalPermissions = Permission::query()->count();

        $roles = Role::query()
            ->withCount([
                'adminUsers as member_count',
                'permissions as permission_count',
            ])
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        $items = $roles->map(function (Role $role) use ($totalPermissions): array {
            $isSuperAdmin = $role->code === RoleCode::SUPER_ADMIN->value;

            return [
                'id' => (int) $role->id,
                'code' => $role->code,
                'name' => $role->name,
                'description' => $role->description,
                'member_count' => (int) $role->member_count,
                'permission_count' => $isSuperAdmin ? $totalPermissions : (int) $role->permission_count,
            ];
        })->values()->all();

        return ['items' => $items];
    }

    public function getRole(int $id): array
    {
        $role = Role::query()->find($id);
        if (! $role || ! in_array($role->code, RoleCode::values(), true)) {
            throw ApiException::fromCode(ErrorCode::NOT_FOUND, '角色不存在');
        }

        $isSuperAdmin = $role->code === RoleCode::SUPER_ADMIN->value;

        $permissions = $isSuperAdmin
            ? Permission::query()
                ->orderBy('module')
                ->orderBy('sort_order')
                ->orderBy('id')
                ->get()
            : $role->permissions()
                ->orderBy('permissions.module')
                ->orderBy('permissions.sort_order')
                ->orderBy('permissions.id')
                ->get();

        return [
            'id' => (int) $role->id,
            'code' => $role->code,
            'name' => $role->name,
            'description' => $role->description,
            'member_count' => (int) $role->adminUsers()->count(),
            'is_protected_core' => $isSuperAdmin,
            'permissions' => $permissions->map(fn (Permission $permission): array => [
                'id' => (int) $permission->id,
                'code' => $permission->code,
                'name' => $permission->name,
                'module' => $permission->module,
                'permission_type' => $permission->permission_type,
            ])->values()->all(),
        ];
    }

    public function updateRolePermissions(AdminUser $actor, int $roleId, array $permissionIds): array
    {
        $this->assertActorIsActiveSuperAdmin($actor);

        return DB::transaction(function () use ($actor, $roleId, $permissionIds): array {
            $superRole = $this->lockSuperAdminRole();

            if ((int) $roleId === (int) $superRole->id) {
                throw ApiException::fromCode(
                    ErrorCode::SUPER_ADMIN_ONLY,
                    '超级管理员角色权限矩阵为只读，不可调整',
                );
            }

            $role = Role::query()->whereKey($roleId)->lockForUpdate()->first();
            if (! $role || ! in_array($role->code, RoleCode::values(), true)) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '角色不存在');
            }

            if ($role->code === RoleCode::SUPER_ADMIN->value) {
                throw ApiException::fromCode(
                    ErrorCode::SUPER_ADMIN_ONLY,
                    '超级管理员角色权限矩阵为只读，不可调整',
                );
            }

            $normalizedPermissionIds = $this->normalizeIds($permissionIds);

            $permissions = [];
            if ($normalizedPermissionIds !== []) {
                $lockedPermissions = Permission::query()
                    ->whereIn('id', $normalizedPermissionIds)
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get();

                foreach ($lockedPermissions as $permission) {
                    $permissions[(int) $permission->id] = $permission;
                }
            }

            foreach ($normalizedPermissionIds as $permissionId) {
                if (! isset($permissions[$permissionId])) {
                    throw $this->validationError('permission_ids', '包含不存在的权限项');
                }
            }

            foreach ($permissions as $permission) {
                $codeEnum = PermissionCode::tryFrom($permission->code);
                if ($codeEnum?->isSuperAdminOnly()) {
                    throw ApiException::fromCode(
                        ErrorCode::SUPER_ADMIN_ONLY,
                        '超级管理员专属权限不能授予其他角色',
                    );
                }
            }

            $affectedAdminIds = DB::table('admin_user_roles')
                ->where('role_id', (int) $role->id)
                ->orderBy('admin_user_id')
                ->pluck('admin_user_id')
                ->map(fn ($value): int => (int) $value)
                ->unique()
                ->sort()
                ->values()
                ->all();

            if ($affectedAdminIds !== []) {
                AdminUser::query()
                    ->whereIn('id', $affectedAdminIds)
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get();
            }

            RolePermission::query()->where('role_id', (int) $role->id)->delete();
            foreach ($normalizedPermissionIds as $permissionId) {
                RolePermission::query()->create([
                    'role_id' => (int) $role->id,
                    'permission_id' => $permissionId,
                ]);
            }

            $this->assertActiveSuperAdminExists('必须至少保留一名有效超级管理员');

            $this->operationLogs->recordBusinessOperation(
                admin: $actor,
                module: 'role',
                action: 'update_permissions',
                summary: '调整角色权限矩阵',
                targetType: 'role',
                targetId: (int) $role->id,
                detail: [
                    'role_id' => (int) $role->id,
                    'permission_ids' => $normalizedPermissionIds,
                    'permission_count' => count($normalizedPermissionIds),
                ],
            );

            return [
                'role_id' => (int) $role->id,
                'permission_count' => count($normalizedPermissionIds),
                'updated' => true,
            ];
        });
    }

    public function listPermissions(array $filters = []): array
    {
        $query = Permission::query();

        if (! empty($filters['module'])) {
            $query->where('module', $filters['module']);
        }

        if (! empty($filters['permission_type'])) {
            $query->where('permission_type', $filters['permission_type']);
        }

        $permissions = $query
            ->orderBy('module')
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        return $permissions->map(fn (Permission $permission): array => [
            'id' => (int) $permission->id,
            'code' => $permission->code,
            'name' => $permission->name,
            'module' => $permission->module,
            'permission_type' => $permission->permission_type,
            'sort_order' => (int) $permission->sort_order,
        ])->values()->all();
    }

    private function assertActorIsActiveSuperAdmin(AdminUser $actor, ?string $message = null): void
    {
        $freshActor = AdminUser::query()->find($actor->id);

        if (
            ! $freshActor
            || $freshActor->status !== 'active'
            || ! $freshActor->hasRole(RoleCode::SUPER_ADMIN->value)
        ) {
            throw ApiException::fromCode(ErrorCode::SUPER_ADMIN_ONLY, $message);
        }
    }

    private function lockSuperAdminRole(): Role
    {
        $role = Role::query()
            ->where('code', RoleCode::SUPER_ADMIN->value)
            ->lockForUpdate()
            ->first();

        if (! $role) {
            throw ApiException::fromCode(ErrorCode::SUPER_ADMIN_PROTECTION);
        }

        return $role;
    }

    /**
     * @param  list<int|string>  $roleIds
     * @return array<int, Role>
     */
    private function lockRoles(array $roleIds, Role $superRole): array
    {
        $normalized = $this->normalizeIds($roleIds);
        $superRoleId = (int) $superRole->id;

        $otherIds = array_values(array_filter(
            $normalized,
            fn (int $id): bool => $id !== $superRoleId,
        ));
        sort($otherIds);

        $found = [];
        if ($otherIds !== []) {
            $locked = Role::query()
                ->whereIn('id', $otherIds)
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            foreach ($locked as $role) {
                $found[(int) $role->id] = $role;
            }
        }

        if (in_array($superRoleId, $normalized, true)) {
            $found[$superRoleId] = $superRole;
        }

        ksort($found);

        return $found;
    }

    private function assertActiveSuperAdminExists(?string $message = null): void
    {
        $exists = DB::table('admin_user_roles')
            ->join('roles', 'roles.id', '=', 'admin_user_roles.role_id')
            ->join('admin_users', 'admin_users.id', '=', 'admin_user_roles.admin_user_id')
            ->where('roles.code', RoleCode::SUPER_ADMIN->value)
            ->where('admin_users.status', 'active')
            ->exists();

        if (! $exists) {
            throw ApiException::fromCode(ErrorCode::SUPER_ADMIN_PROTECTION, $message);
        }
    }

    /**
     * @param  array<int|string>  $ids
     * @return list<int>
     */
    private function normalizeIds(array $ids): array
    {
        $normalized = array_values(array_unique(array_map('intval', $ids)));
        sort($normalized);

        return $normalized;
    }

    private function validationError(string $field, string $message): ApiException
    {
        return ApiException::fromCode(
            ErrorCode::VALIDATION_FAILED,
            ErrorCode::VALIDATION_FAILED->defaultMessage(),
            ['errors' => [$field => [$message]]],
        );
    }

    private function isUniqueViolation(QueryException $exception): bool
    {
        $sqlState = $exception->errorInfo[0] ?? (string) $exception->getCode();

        return in_array($sqlState, ['23505', '23000'], true);
    }

    private function formatAdminListItem(AdminUser $admin): array
    {
        return [
            'id' => (int) $admin->id,
            'username' => $admin->username,
            'name' => $admin->name,
            'phone' => $this->maskPhone($admin->phone),
            'roles' => $admin->roles
                ->map(fn (Role $role): array => [
                    'id' => (int) $role->id,
                    'name' => $role->name,
                ])
                ->values()
                ->all(),
            'status' => $admin->status,
            'last_login_at' => $admin->last_login_at?->toIso8601String(),
        ];
    }

    private function formatAdminDetail(AdminUser $admin): array
    {
        return [
            'id' => (int) $admin->id,
            'username' => $admin->username,
            'name' => $admin->name,
            'phone' => $this->maskPhone($admin->phone),
            'status' => $admin->status,
            'must_change_password' => (bool) $admin->must_change_password,
            'roles' => $admin->roles
                ->map(fn (Role $role): array => [
                    'id' => (int) $role->id,
                    'code' => $role->code,
                    'name' => $role->name,
                ])
                ->values()
                ->all(),
            'last_login_at' => $admin->last_login_at?->toIso8601String(),
        ];
    }

    private function maskPhone(?string $phone): ?string
    {
        if ($phone === null) {
            return null;
        }

        $trimmed = trim($phone);
        if ($trimmed === '') {
            return null;
        }

        $length = mb_strlen($trimmed);
        if ($length < 7) {
            return $trimmed;
        }

        return mb_substr($trimmed, 0, 3)
            .str_repeat('*', max($length - 7, 4))
            .mb_substr($trimmed, -4);
    }
}
