<?php

use App\Http\Controllers\User\AuthController;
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

Route::prefix('auth')->group(function (): void {
    Route::post('wechat-login', [AuthController::class, 'wechatLogin']);
    Route::post('logout', [AuthController::class, 'logout'])->middleware('auth.mini:required');
});

Route::prefix('admin')->group(base_path('routes/admin.php'));
