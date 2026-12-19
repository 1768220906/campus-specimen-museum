<?php

use App\Http\Controllers\Admin\BorrowingController as AdminBorrowingController;
use App\Http\Controllers\User\ActivityController as UserActivityController;
use App\Http\Controllers\User\AuthController;
use App\Http\Controllers\User\BorrowingController as UserBorrowingController;
use App\Http\Controllers\User\SpecimenController;
use App\Http\Controllers\User\UserProfileController;
use App\Http\Controllers\User\VisitReservationController as UserVisitReservationController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes (/api/v1/*)
|--------------------------------------------------------------------------
|
| Registered in bootstrap/app.php with apiPrefix: 'api/v1'.
| Ordinary user & public routes (U-*) live here.
| Admin routes (A-*) are mounted once under /admin without duplicating api middleware.
|
*/

// User Auth (U-AUTH-01..02)
Route::prefix('auth')->group(function (): void {
    Route::post('wechat-login', [AuthController::class, 'wechatLogin']);
    Route::post('logout', [AuthController::class, 'logout'])->middleware('auth.mini:required');
});

// User Profile, Phone Binding, Overview, Favorites & Browse History (U-USER-01..05, U-SP-07..09)
Route::prefix('user')->middleware('auth.mini:required')->group(function (): void {
    Route::get('profile', [UserProfileController::class, 'show']);
    Route::patch('profile', [UserProfileController::class, 'update']);
    Route::post('phone-code', [UserProfileController::class, 'sendPhoneCode']);
    Route::post('bind-phone', [UserProfileController::class, 'bindPhone']);
    Route::get('overview', [UserProfileController::class, 'overview']);
    Route::get('favorites', [SpecimenController::class, 'myFavorites']);
    Route::get('browse-history', [SpecimenController::class, 'browseHistory']);
    Route::delete('browse-history', [SpecimenController::class, 'clearBrowseHistory']);
    Route::get('borrowings', [UserBorrowingController::class, 'index']);
    Route::get('reservations', [UserVisitReservationController::class, 'index']);
    Route::get('reservations/{id}/status', [UserVisitReservationController::class, 'status'])->whereNumber('id');
    Route::get('activity-registrations', [UserActivityController::class, 'myRegistrations']);
});

// Visit Reservations Public & User Actions (U-VIS-01..04, U-VIS-06, U-VIS-08)
Route::prefix('visit')->group(function (): void {
    Route::get('rules', [UserVisitReservationController::class, 'rules']);
    Route::get('available-dates', [UserVisitReservationController::class, 'availableDates']);
    Route::get('time-slots', [UserVisitReservationController::class, 'timeSlots']);

    Route::middleware('auth.mini:required')->group(function (): void {
        Route::post('reservations', [UserVisitReservationController::class, 'store']);
        Route::get('reservations/{id}', [UserVisitReservationController::class, 'show'])->whereNumber('id');
        Route::post('reservations/{id}/cancel', [UserVisitReservationController::class, 'cancel'])->whereNumber('id');
    });
});

// Science Activities & Registrations (U-ACT-01..03, U-ACT-05..06)
Route::get('activities', [UserActivityController::class, 'index'])->middleware('auth.mini:optional');
Route::get('activities/{id}', [UserActivityController::class, 'show'])->whereNumber('id')->middleware('auth.mini:optional');
Route::post('activities/{id}/register', [UserActivityController::class, 'register'])->whereNumber('id')->middleware('auth.mini:required');
Route::get('activity-registrations/{id}', [UserActivityController::class, 'myRegistrationDetail'])->whereNumber('id')->middleware('auth.mini:required');
Route::post('activity-registrations/{id}/cancel', [UserActivityController::class, 'cancelRegistration'])->whereNumber('id')->middleware('auth.mini:required');

// User Specimen Borrowings (U-BRW-01..03, U-BRW-05..06)
Route::prefix('borrowings')->middleware('auth.mini:required')->group(function (): void {
    Route::post('/', [UserBorrowingController::class, 'store']);
    Route::get('{id}', [UserBorrowingController::class, 'show'])->whereNumber('id');
    Route::post('{id}/cancel', [UserBorrowingController::class, 'cancel'])->whereNumber('id');
    Route::post('{id}/attachments', [UserBorrowingController::class, 'uploadAttachment'])->whereNumber('id');
    Route::delete('{id}/attachments/{attachmentId}', [UserBorrowingController::class, 'deleteAttachment'])
        ->whereNumber('id')
        ->whereNumber('attachmentId');
});

// Private Signed Borrowing Attachment Download (10-minute temporary signed URL)
Route::get('private/borrowing-attachments/{attachment}', [AdminBorrowingController::class, 'downloadSignedAttachment'])
    ->whereNumber('attachment')
    ->name('api.v1.private.borrowing-attachments.download');

// Specimens Public & Optional-Auth & Favorite Actions (U-SP-01..06)
Route::get('specimen-categories', [SpecimenController::class, 'categories']);
Route::get('specimens', [SpecimenController::class, 'index']);
Route::get('specimens/search', [SpecimenController::class, 'search']);
Route::get('specimens/{id}', [SpecimenController::class, 'show'])->whereNumber('id')->middleware('auth.mini:optional');
Route::post('specimens/{id}/favorite', [SpecimenController::class, 'favorite'])->whereNumber('id')->middleware('auth.mini:required');
Route::delete('specimens/{id}/favorite', [SpecimenController::class, 'unfavorite'])->whereNumber('id')->middleware('auth.mini:required');

// Admin API Routes (/api/v1/admin/*)
Route::prefix('admin')->group(base_path('routes/admin.php'));
