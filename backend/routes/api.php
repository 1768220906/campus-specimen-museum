<?php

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

Route::prefix('admin')->group(base_path('routes/admin.php'));
