<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Default Filesystem Disk
    |--------------------------------------------------------------------------
    |
    | Here you may specify the default filesystem disk that should be used
    | by the framework. The "local" disk, as well as a variety of cloud
    | based disks are available to your application for file storage.
    |
    */

    'default' => env('FILESYSTEM_DISK', 'local'),

    /*
    |--------------------------------------------------------------------------
    | Filesystem Disks
    |--------------------------------------------------------------------------
    |
    | Below you may configure as many filesystem disks as necessary, and you
    | may even configure multiple disks for the same driver. Examples for
    | most supported storage drivers are configured here for reference.
    |
    | Supported drivers: "local", "ftp", "sftp", "s3"
    |
    */

    'disks' => [

        'local' => [
            'driver' => 'local',
            'root' => storage_path('app/private'),
            'serve' => true,
            'throw' => false,
            'report' => false,
        ],

        'public' => [
            'driver' => 'local',
            'root' => storage_path('app/public'),
            'url' => rtrim(env('APP_URL', 'http://localhost'), '/').'/storage',
            'visibility' => 'public',
            'throw' => false,
            'report' => false,
        ],

        's3' => [
            'driver' => 's3',
            'key' => env('AWS_ACCESS_KEY_ID'),
            'secret' => env('AWS_SECRET_ACCESS_KEY'),
            'region' => env('AWS_DEFAULT_REGION'),
            'bucket' => env('AWS_BUCKET'),
            'url' => env('AWS_URL'),
            'endpoint' => env('AWS_ENDPOINT'),
            'use_path_style_endpoint' => env('AWS_USE_PATH_STYLE_ENDPOINT', false),
            'throw' => false,
            'report' => false,
        ],

        'cloudbase_pg_public' => [
            'driver' => 'cloudbase_pg',
            'base_url' => env(
                'CLOUDBASE_STORAGE_BASE_URL',
                'https://'.env('CLOUDBASE_ENV_ID', '').'.api.tcloudbasegateway.com/v1/storages',
            ),
            'bucket' => env('CLOUDBASE_STORAGE_BUCKET', 'campus-specimen-museum'),
            'api_key' => env('CLOUDBASE_API_KEY', ''),
            'key_prefix' => env('CLOUDBASE_STORAGE_PUBLIC_PREFIX', 'public'),
            'url' => rtrim(env('APP_URL', 'http://localhost'), '/').'/api/v1/media',
            'timeout' => (int) env('CLOUDBASE_STORAGE_TIMEOUT', 30),
            'throw' => true,
        ],

        'cloudbase_pg_private' => [
            'driver' => 'cloudbase_pg',
            'base_url' => env(
                'CLOUDBASE_STORAGE_BASE_URL',
                'https://'.env('CLOUDBASE_ENV_ID', '').'.api.tcloudbasegateway.com/v1/storages',
            ),
            'bucket' => env('CLOUDBASE_STORAGE_BUCKET', 'campus-specimen-museum'),
            'api_key' => env('CLOUDBASE_API_KEY', ''),
            'key_prefix' => env('CLOUDBASE_STORAGE_PRIVATE_PREFIX', 'private'),
            'url' => '',
            'timeout' => (int) env('CLOUDBASE_STORAGE_TIMEOUT', 30),
            'throw' => true,
        ],

    ],

    /*
    |--------------------------------------------------------------------------
    | Symbolic Links
    |--------------------------------------------------------------------------
    |
    | Here you may configure the symbolic links that will be created when the
    | `storage:link` Artisan command is executed. The array keys should be
    | the locations of the links and the values should be their targets.
    |
    */

    'links' => [
        public_path('storage') => storage_path('app/public'),
    ],

];
