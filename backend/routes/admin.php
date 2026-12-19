<?php

use App\Http\Controllers\Admin\AdminUserController;
use App\Http\Controllers\Admin\AuthController;
use App\Http\Controllers\Admin\MediaController;
use App\Http\Controllers\Admin\RolePermissionController;
use App\Http\Controllers\Admin\SpecimenCategoryController;
use App\Http\Controllers\Admin\SpecimenController;
use App\Http\Controllers\Admin\SystemSettingController;
use App\Http\Controllers\Admin\UserController;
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

// Admin Auth (A-AUTH-01..04)
Route::post('/auth/login', [AuthController::class, 'login']);

Route::middleware('auth.admin')->group(function (): void {
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::put('/auth/password', [AuthController::class, 'changePassword']);

    // Admin Users & RBAC (A-RBAC-01..11)
    Route::get('/admin-users', [AdminUserController::class, 'index'])
        ->middleware('perm:admin_user.view');
    Route::get('/admin-users/{id}', [AdminUserController::class, 'show'])
        ->whereNumber('id')
        ->middleware('perm:admin_user.view');
    Route::post('/admin-users', [AdminUserController::class, 'store'])
        ->middleware('perm:admin_user.create');
    Route::patch('/admin-users/{id}', [AdminUserController::class, 'update'])
        ->whereNumber('id')
        ->middleware('perm:admin_user.update');
    Route::patch('/admin-users/{id}/status', [AdminUserController::class, 'updateStatus'])
        ->whereNumber('id')
        ->middleware('perm:admin_user.status');
    Route::post('/admin-users/{id}/reset-password', [AdminUserController::class, 'resetPassword'])
        ->whereNumber('id')
        ->middleware('perm:admin_user.reset_password');
    Route::put('/admin-users/{id}/roles', [AdminUserController::class, 'assignRoles'])
        ->whereNumber('id')
        ->middleware('perm:admin_user.assign_role');

    Route::get('/roles', [RolePermissionController::class, 'roles'])
        ->middleware('perm:role.view');
    Route::get('/roles/{id}', [RolePermissionController::class, 'showRole'])
        ->whereNumber('id')
        ->middleware('perm:role.view');
    Route::put('/roles/{id}/permissions', [RolePermissionController::class, 'updateRolePermissions'])
        ->whereNumber('id')
        ->middleware('perm:role.update_permission');
    Route::get('/permissions', [RolePermissionController::class, 'permissions'])
        ->middleware('perm:permission.view');

    // Mini Program User Management (A-USR-01..04)
    Route::get('/users', [UserController::class, 'index'])
        ->middleware('perm:user.view');
    Route::get('/users/{id}', [UserController::class, 'show'])
        ->whereNumber('id')
        ->middleware('perm:user.view');
    Route::patch('/users/{id}/status', [UserController::class, 'updateStatus'])
        ->whereNumber('id')
        ->middleware('perm:user.status');
    Route::get('/users/{id}/records', [UserController::class, 'records'])
        ->whereNumber('id')
        ->middleware('perm:user.view');

    // System Settings (A-CFG-01..02)
    Route::get('/system-settings', [SystemSettingController::class, 'show'])
        ->middleware('perm:system_setting.view');
    Route::put('/system-settings', [SystemSettingController::class, 'update'])
        ->middleware('perm:system_setting.update');

    // Public Media Upload (A-MEDIA-01)
    Route::post('/media/images', [MediaController::class, 'upload'])
        ->middleware('perm:media.upload');

    // Specimen Categories (A-SCAT-01..05)
    Route::get('/specimen-categories', [SpecimenCategoryController::class, 'index'])
        ->middleware('perm:specimen_category.view');
    Route::get('/specimen-categories/{id}', [SpecimenCategoryController::class, 'show'])
        ->whereNumber('id')
        ->middleware('perm:specimen_category.view');
    Route::post('/specimen-categories', [SpecimenCategoryController::class, 'store'])
        ->middleware('perm:specimen_category.create');
    Route::patch('/specimen-categories/{id}', [SpecimenCategoryController::class, 'update'])
        ->whereNumber('id')
        ->middleware('perm:specimen_category.update');
    Route::delete('/specimen-categories/{id}', [SpecimenCategoryController::class, 'destroy'])
        ->whereNumber('id')
        ->middleware('perm:specimen_category.delete');

    // Specimens & Images (A-SP-01..09)
    Route::get('/specimens', [SpecimenController::class, 'index'])
        ->middleware('perm:specimen.view');
    Route::get('/specimens/{id}', [SpecimenController::class, 'show'])
        ->whereNumber('id')
        ->middleware('perm:specimen.view');
    Route::post('/specimens', [SpecimenController::class, 'store'])
        ->middleware('perm:specimen.create');
    Route::patch('/specimens/{id}', [SpecimenController::class, 'update'])
        ->whereNumber('id')
        ->middleware('perm:specimen.update');
    Route::patch('/specimens/{id}/status', [SpecimenController::class, 'updateStatus'])
        ->whereNumber('id')
        ->middleware('perm:specimen.status');
    Route::delete('/specimens/{id}', [SpecimenController::class, 'destroy'])
        ->whereNumber('id')
        ->middleware('perm:specimen.delete');
    Route::post('/specimens/{id}/images', [SpecimenController::class, 'uploadImages'])
        ->whereNumber('id')
        ->middleware('perm:specimen.image_manage');
    Route::put('/specimens/{id}/images/order', [SpecimenController::class, 'updateImagesOrder'])
        ->whereNumber('id')
        ->middleware('perm:specimen.image_manage');
    Route::delete('/specimens/{id}/images/{imageId}', [SpecimenController::class, 'destroyImage'])
        ->whereNumber('id')
        ->whereNumber('imageId')
        ->middleware('perm:specimen.image_manage');
});
