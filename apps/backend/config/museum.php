<?php

return [
    'token_expiration_minutes' => (int) env('SANCTUM_EXPIRATION', 10080), // 7 days default

    'private_url_ttl_minutes' => (int) env('PRIVATE_URL_TTL_MINUTES', 10),

    'public_disk' => env('MUSEUM_PUBLIC_DISK', 'public'),
    'private_disk' => env('MUSEUM_PRIVATE_DISK', 'local'),

    'wechat' => [
        'app_id' => env('WECHAT_APPID', ''),
        'app_secret' => env('WECHAT_APP_SECRET', ''),
        'mock_enabled' => (bool) env('WECHAT_MOCK_ENABLED', false),
    ],

    'sms' => [
        'driver' => env('SMS_DRIVER', 'log'),
        'mock_code' => env('SMS_MOCK_CODE'),
    ],

    'initial_admin' => [
        'username' => env('INIT_ADMIN_USERNAME', ''),
        'password' => env('INIT_ADMIN_PASSWORD', ''),
        'name' => env('INIT_ADMIN_NAME', '系统超级管理员'),
    ],

    'idempotency' => [
        'store' => env('IDEMPOTENCY_STORE', 'idempotency'),
        'ttl_seconds' => (int) env('IDEMPOTENCY_TTL_SECONDS', 86400),
        'lock_seconds' => (int) env('IDEMPOTENCY_LOCK_SECONDS', 30),
        'generation' => env('IDEMPOTENCY_GENERATION', 'v1'),
    ],
];
