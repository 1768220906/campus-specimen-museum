<?php

use App\Http\Controllers\Admin\AdminUserController;
use App\Http\Controllers\Admin\AuthController;
use App\Http\Controllers\Admin\RolePermissionController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Admin API Routes (/api/v1/admin/*)
|--------------------------------------------------------------------------
|
| Loaded exactly once from routes/api.php inside Route::prefix('admin').
| Declare only the path segments after /api/v1/admin here.
|
*/

// A-AUTH-01 管理员登录（公开）
Route::post('/auth/login', [AuthController::class, 'login']);

Route::middleware('auth.admin')->group(function (): void {
    // A-AUTH-02 管理员退出登录
    Route::post('/auth/logout', [AuthController::class, 'logout']);

    // A-AUTH-03 获取当前管理员信息
    Route::get('/auth/me', [AuthController::class, 'me']);

    // A-AUTH-04 修改当前管理员密码
    Route::put('/auth/password', [AuthController::class, 'changePassword']);

    // A-RBAC-01 管理员列表
    Route::get('/admin-users', [AdminUserController::class, 'index'])
        ->middleware('perm:admin_user.view');

    // A-RBAC-02 管理员详情
    Route::get('/admin-users/{id}', [AdminUserController::class, 'show'])
        ->middleware('perm:admin_user.view');

    // A-RBAC-03 创建管理员
    Route::post('/admin-users', [AdminUserController::class, 'store'])
        ->middleware('perm:admin_user.create');

    // A-RBAC-04 修改管理员资料
    Route::patch('/admin-users/{id}', [AdminUserController::class, 'update'])
        ->middleware('perm:admin_user.update');

    // A-RBAC-05 启用或停用管理员
    Route::patch('/admin-users/{id}/status', [AdminUserController::class, 'updateStatus'])
        ->middleware('perm:admin_user.status');

    // A-RBAC-06 重置管理员密码
    Route::post('/admin-users/{id}/reset-password', [AdminUserController::class, 'resetPassword'])
        ->middleware('perm:admin_user.reset_password');

    // A-RBAC-07 分配管理员角色
    Route::put('/admin-users/{id}/roles', [AdminUserController::class, 'assignRoles'])
        ->middleware('perm:admin_user.assign_role');

    // A-RBAC-08 固定角色列表
    Route::get('/roles', [RolePermissionController::class, 'roles'])
        ->middleware('perm:role.view');

    // A-RBAC-09 角色详情
    Route::get('/roles/{id}', [RolePermissionController::class, 'showRole'])
        ->middleware('perm:role.view');

    // A-RBAC-10 调整角色权限
    Route::put('/roles/{id}/permissions', [RolePermissionController::class, 'updateRolePermissions'])
        ->middleware('perm:role.update_permission');

    // A-RBAC-11 权限项列表
    Route::get('/permissions', [RolePermissionController::class, 'permissions'])
        ->middleware('perm:permission.view');
});
