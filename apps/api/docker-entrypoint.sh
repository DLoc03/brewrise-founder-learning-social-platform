#!/bin/sh
set -e

# Local acceptance only: when no APP_KEY is provided, generate one once
# and persist it in the storage volume. A fresh key on every container
# start invalidates existing session cookies, so the browser still holds
# a session cookie while the API answers 401 and the header shows the
# login button. Set APP_KEY in the environment to override.
if [ -z "$APP_KEY" ]; then
    key_file="storage/app/.app-key"
    mkdir -p storage/app
    if [ -s "$key_file" ]; then
        APP_KEY="$(cat "$key_file")"
    else
        APP_KEY="base64:$(php -r 'echo base64_encode(random_bytes(32));')"
        printf '%s' "$APP_KEY" > "$key_file"
    fi
    export APP_KEY
fi

php artisan migrate --force

# Seed sample accounts only into an empty database, so restarting the
# container never resets acceptance data.
users="$(php artisan tinker --execute="echo App\\Models\\User::count();" 2>/dev/null | tail -n 1 | tr -dc '0-9')"
if [ -z "$users" ] || [ "$users" = "0" ]; then
    php artisan db:seed --force
fi

# Cache framework configuration/routes so each request does not re-read
# every config file and route definition. Rebuilt on every container start.
php artisan config:cache
php artisan route:cache

exec php artisan serve --host=0.0.0.0 --port=8000
