<?php

namespace App\Providers;

use App\Storage\CloudBasePgFilesystemAdapter;
use App\Support\ReminderConfigValidator;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;
use League\Flysystem\Filesystem;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        ReminderConfigValidator::validate();

        if ($this->app->environment('production') && str_starts_with((string) config('app.url'), 'https://')) {
            URL::forceScheme('https');
        }

        Storage::extend('cloudbase_pg', function ($app, array $config): FilesystemAdapter {
            $adapter = new CloudBasePgFilesystemAdapter(
                baseUrl: (string) ($config['base_url'] ?? ''),
                bucket: (string) ($config['bucket'] ?? ''),
                apiKey: (string) ($config['api_key'] ?? ''),
                prefix: (string) ($config['key_prefix'] ?? ''),
                publicUrlBase: (string) ($config['url'] ?? ''),
                timeoutSeconds: (int) ($config['timeout'] ?? 30),
            );

            return new FilesystemAdapter(
                new Filesystem($adapter, $config),
                $adapter,
                $config,
            );
        });
    }
}
