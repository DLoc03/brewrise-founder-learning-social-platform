#!/bin/sh
set -e

# Local acceptance only: generate an ephemeral key when none is provided.
# Sessions reset when the container restarts; set APP_KEY in the
# environment to keep them stable.
if [ -z "$APP_KEY" ]; then
    APP_KEY="base64:$(php -r 'echo base64_encode(random_bytes(32));')"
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
