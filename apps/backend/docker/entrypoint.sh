#!/bin/sh
set -eu

cd /var/www/html

# Ensure writable runtime directories exist
mkdir -p \
    storage/app/public \
    storage/app/private \
    storage/framework/cache/data \
    storage/framework/sessions \
    storage/framework/views \
    storage/logs \
    bootstrap/cache

chown -R www-data:www-data storage bootstrap/cache

# Ensure public storage symlink exists when using local public disk
if [ ! -L public/storage ] && [ ! -e public/storage ]; then
    php artisan storage:link || true
fi

# Validate boot-critical configuration and cache routes/config/views for production
if [ "${APP_ENV:-production}" = "production" ]; then
    php artisan config:cache
    php artisan route:cache
    php artisan view:cache
fi

# Run migrations only when explicitly opted in
if [ "${AUTO_MIGRATE:-false}" = "true" ]; then
    php artisan migrate --force
fi

# Ensure runtime files created during boot remain writable by php-fpm (www-data)
chown -R www-data:www-data storage bootstrap/cache

exec "$@"
