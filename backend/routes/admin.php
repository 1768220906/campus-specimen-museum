<?php

use App\Http\Controllers\Admin\ActivityController;
use App\Http\Controllers\Admin\AdminUserController;
use App\Http\Controllers\Admin\AnnouncementController;
use App\Http\Controllers\Admin\AuthController;
use App\Http\Controllers\Admin\BannerController;
use App\Http\Controllers\Admin\BorrowingController;
use App\Http\Controllers\Admin\DashboardController;
use App\Http\Controllers\Admin\InventoryController;
use App\Http\Controllers\Admin\MediaController;
use App\Http\Controllers\Admin\NotificationController;
use App\Http\Controllers\Admin\OperationLogController;
use App\Http\Controllers\Admin\RolePermissionController;
use App\Http\Controllers\Admin\ScienceArticleController;
use App\Http\Controllers\Admin\SpecimenCategoryController;
use App\Http\Controllers\Admin\SpecimenController;
use App\Http\Controllers\Admin\SystemSettingController;
use App\Http\Controllers\Admin\UserController;
use App\Http\Controllers\Admin\VisitReservationController;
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

    // Inventory Management (A-INV-01..09)
    Route::get('/inventory', [InventoryController::class, 'index'])
        ->middleware('perm:inventory.view');
    Route::get('/inventory/logs', [InventoryController::class, 'logs'])
        ->middleware('perm:inventory.view');
    Route::get('/inventory/anomalies', [InventoryController::class, 'anomalies'])
        ->middleware('perm:inventory.view');
    Route::get('/inventory/anomalies/{id}', [InventoryController::class, 'showAnomaly'])
        ->whereNumber('id')
        ->middleware('perm:inventory.view');
    Route::post('/inventory/anomalies/{id}/repair-complete', [InventoryController::class, 'repairAnomaly'])
        ->whereNumber('id')
        ->middleware('perm:inventory.anomaly_process');
    Route::post('/inventory/anomalies/{id}/scrap-writeoff', [InventoryController::class, 'scrapAnomaly'])
        ->whereNumber('id')
        ->middleware('perm:inventory.anomaly_process');
    Route::post('/inventory/inbound', [InventoryController::class, 'inbound'])
        ->middleware('perm:inventory.inbound');
    Route::post('/inventory/adjustments', [InventoryController::class, 'adjust'])
        ->middleware('perm:inventory.adjust');
    Route::get('/inventory/{specimenId}', [InventoryController::class, 'show'])
        ->whereNumber('specimenId')
        ->middleware('perm:inventory.view');

    // Admin Specimen Borrowings (A-BRW-01..08)
    Route::get('/borrowings', [BorrowingController::class, 'index'])
        ->middleware('perm:borrowing.view');
    Route::get('/borrowings/{id}', [BorrowingController::class, 'show'])
        ->whereNumber('id')
        ->middleware('perm:borrowing.view');
    Route::get('/borrowings/{id}/attachments/{attachmentId}', [BorrowingController::class, 'attachmentUrl'])
        ->whereNumber('id')
        ->whereNumber('attachmentId')
        ->middleware('perm:borrowing.view');
    Route::post('/borrowings/{id}/approve', [BorrowingController::class, 'approve'])
        ->whereNumber('id')
        ->middleware('perm:borrowing.review');
    Route::post('/borrowings/{id}/reject', [BorrowingController::class, 'reject'])
        ->whereNumber('id')
        ->middleware('perm:borrowing.review');
    Route::post('/borrowings/{id}/cancel', [BorrowingController::class, 'cancel'])
        ->whereNumber('id')
        ->middleware('perm:borrowing.cancel');
    Route::post('/borrowings/{id}/lend', [BorrowingController::class, 'lend'])
        ->whereNumber('id')
        ->middleware('perm:borrowing.lend');
    Route::post('/borrowings/{id}/returns', [BorrowingController::class, 'acceptReturn'])
        ->whereNumber('id')
        ->middleware('perm:borrowing.return');

    // Admin Visit Reservations, Time Slots & Closed Dates (A-VIS-01..13)
    Route::get('/visit-reservations', [VisitReservationController::class, 'index'])
        ->middleware('perm:visit_reservation.view');
    Route::get('/visit-reservations/{id}', [VisitReservationController::class, 'show'])
        ->whereNumber('id')
        ->middleware('perm:visit_reservation.view');
    Route::post('/visit-reservations/{id}/approve', [VisitReservationController::class, 'approve'])
        ->whereNumber('id')
        ->middleware('perm:visit_reservation.review');
    Route::post('/visit-reservations/{id}/reject', [VisitReservationController::class, 'reject'])
        ->whereNumber('id')
        ->middleware('perm:visit_reservation.review');
    Route::post('/visit-reservations/{id}/cancel', [VisitReservationController::class, 'cancel'])
        ->whereNumber('id')
        ->middleware('perm:visit_reservation.cancel');
    Route::post('/visit-reservations/{id}/arrival-check', [VisitReservationController::class, 'arrivalCheck'])
        ->whereNumber('id')
        ->middleware('perm:visit_reservation.arrival_check');

    Route::get('/visit-time-slots', [VisitReservationController::class, 'timeSlots'])
        ->middleware('perm:visit_slot.view');
    Route::post('/visit-time-slots', [VisitReservationController::class, 'storeTimeSlot'])
        ->middleware('perm:visit_slot.create');
    Route::patch('/visit-time-slots/{id}', [VisitReservationController::class, 'updateTimeSlot'])
        ->whereNumber('id')
        ->middleware('perm:visit_slot.update');
    Route::patch('/visit-time-slots/{id}/status', [VisitReservationController::class, 'updateTimeSlotStatus'])
        ->whereNumber('id')
        ->middleware('perm:visit_slot.status');

    Route::get('/visit-closed-dates', [VisitReservationController::class, 'closedDates'])
        ->middleware('perm:visit_closed_date.view');
    Route::post('/visit-closed-dates', [VisitReservationController::class, 'storeClosedDate'])
        ->middleware('perm:visit_closed_date.create');
    Route::delete('/visit-closed-dates/{id}', [VisitReservationController::class, 'destroyClosedDate'])
        ->whereNumber('id')
        ->middleware('perm:visit_closed_date.delete');

    // Admin Science Activities & Registrations (A-ACT-01..11)
    Route::get('/activities', [ActivityController::class, 'index'])
        ->middleware('perm:activity.view');
    Route::get('/activities/{id}', [ActivityController::class, 'show'])
        ->whereNumber('id')
        ->middleware('perm:activity.view');
    Route::post('/activities', [ActivityController::class, 'store'])
        ->middleware('perm:activity.create');
    Route::patch('/activities/{id}', [ActivityController::class, 'update'])
        ->whereNumber('id')
        ->middleware('perm:activity.update');
    Route::patch('/activities/{id}/status', [ActivityController::class, 'updateStatus'])
        ->whereNumber('id')
        ->middleware('perm:activity.status');
    Route::delete('/activities/{id}', [ActivityController::class, 'destroy'])
        ->whereNumber('id')
        ->middleware('perm:activity.delete');
    Route::get('/activities/{id}/registrations', [ActivityController::class, 'registrations'])
        ->whereNumber('id')
        ->middleware('perm:activity.registration_view');
    Route::post('/activity-registrations/{id}/approve', [ActivityController::class, 'approve'])
        ->whereNumber('id')
        ->middleware('perm:activity.review');
    Route::post('/activity-registrations/{id}/reject', [ActivityController::class, 'reject'])
        ->whereNumber('id')
        ->middleware('perm:activity.review');
    Route::post('/activity-registrations/{id}/cancel', [ActivityController::class, 'cancelRegistration'])
        ->whereNumber('id')
        ->middleware('perm:activity.cancel');
    Route::post('/activity-registrations/{id}/attendance', [ActivityController::class, 'recordAttendance'])
        ->whereNumber('id')
        ->middleware('perm:activity.attendance');

    // Admin Science Article Categories & Articles (A-ART-01..11)
    Route::get('/article-categories', [ScienceArticleController::class, 'categories'])
        ->middleware('perm:article_category.view');
    Route::post('/article-categories', [ScienceArticleController::class, 'storeCategory'])
        ->middleware('perm:article_category.create');
    Route::patch('/article-categories/{id}', [ScienceArticleController::class, 'updateCategory'])
        ->whereNumber('id')
        ->middleware('perm:article_category.update');
    Route::delete('/article-categories/{id}', [ScienceArticleController::class, 'destroyCategory'])
        ->whereNumber('id')
        ->middleware('perm:article_category.delete');

    Route::get('/articles', [ScienceArticleController::class, 'index'])
        ->middleware('perm:article.view');
    Route::get('/articles/{id}', [ScienceArticleController::class, 'show'])
        ->whereNumber('id')
        ->middleware('perm:article.view');
    Route::post('/articles', [ScienceArticleController::class, 'store'])
        ->middleware('perm:article.create');
    Route::patch('/articles/{id}', [ScienceArticleController::class, 'update'])
        ->whereNumber('id')
        ->middleware('perm:article.update');
    Route::patch('/articles/{id}/status', [ScienceArticleController::class, 'updateStatus'])
        ->whereNumber('id')
        ->middleware('perm:article.status');
    Route::delete('/articles/{id}', [ScienceArticleController::class, 'destroy'])
        ->whereNumber('id')
        ->middleware('perm:article.delete');
    Route::get('/articles/{id}/engagement', [ScienceArticleController::class, 'engagement'])
        ->whereNumber('id')
        ->middleware('perm:article.engagement');

    // Admin Announcements (A-ANN-01..06)
    Route::get('/announcements', [AnnouncementController::class, 'index'])
        ->middleware('perm:announcement.view');
    Route::get('/announcements/{id}', [AnnouncementController::class, 'show'])
        ->whereNumber('id')
        ->middleware('perm:announcement.view');
    Route::post('/announcements', [AnnouncementController::class, 'store'])
        ->middleware('perm:announcement.create');
    Route::patch('/announcements/{id}', [AnnouncementController::class, 'update'])
        ->whereNumber('id')
        ->middleware('perm:announcement.update');
    Route::patch('/announcements/{id}/status', [AnnouncementController::class, 'updateStatus'])
        ->whereNumber('id')
        ->middleware('perm:announcement.status');
    Route::delete('/announcements/{id}', [AnnouncementController::class, 'destroy'])
        ->whereNumber('id')
        ->middleware('perm:announcement.delete');

    // Admin Banners (A-BAN-01..06)
    Route::get('/banners', [BannerController::class, 'index'])
        ->middleware('perm:banner.view');
    Route::post('/banners', [BannerController::class, 'store'])
        ->middleware('perm:banner.create');
    Route::put('/banners/sort', [BannerController::class, 'sort'])
        ->middleware('perm:banner.sort');
    Route::patch('/banners/{id}', [BannerController::class, 'update'])
        ->whereNumber('id')
        ->middleware('perm:banner.update');
    Route::patch('/banners/{id}/status', [BannerController::class, 'updateStatus'])
        ->whereNumber('id')
        ->middleware('perm:banner.status');
    Route::delete('/banners/{id}', [BannerController::class, 'destroy'])
        ->whereNumber('id')
        ->middleware('perm:banner.delete');

    // Admin Notifications (Read-Only, A-NOT-01..03)
    Route::get('/notifications', [NotificationController::class, 'index'])
        ->middleware('perm:notification.view');
    Route::get('/notifications/stats', [NotificationController::class, 'stats'])
        ->middleware('perm:notification.stats');
    Route::get('/notifications/{id}', [NotificationController::class, 'show'])
        ->whereNumber('id')
        ->middleware('perm:notification.view');

    // Admin Operation Logs (Read-Only, A-LOG-01..02)
    Route::get('/operation-logs', [OperationLogController::class, 'index'])
        ->middleware('perm:operation_log.view');
    Route::get('/operation-logs/{id}', [OperationLogController::class, 'show'])
        ->whereNumber('id')
        ->middleware('perm:operation_log.view');

    // Admin Dashboard & Statistics (A-STAT-01..02)
    Route::get('/dashboard', [DashboardController::class, 'overview'])
        ->middleware('perm:dashboard.view');
    Route::get('/statistics', [DashboardController::class, 'statistics'])
        ->middleware('perm:statistics.view');
});
