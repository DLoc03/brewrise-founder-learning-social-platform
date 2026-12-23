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

# Wait for the database to accept application connections before
# migrating. On a fresh clone the API can start while MySQL is still
# initializing its data directory and application user; migrating
# immediately exits the container with "Connection refused" and the
# stack never recovers on its own. Bounded retries with a clear log
# line; compose also gates on the MySQL healthcheck.
db_host="${DB_HOST:-mysql}"
db_port="${DB_PORT:-3306}"
attempt=1
max_attempts=60
until php -r '
    $host = getenv("DB_HOST") ?: "mysql";
    $port = getenv("DB_PORT") ?: "3306";
    $db = getenv("DB_DATABASE") ?: "brewrise";
    $user = getenv("DB_USERNAME") ?: "brewrise";
    $pass = getenv("DB_PASSWORD") ?: "";
    try {
        new PDO("mysql:host=$host;port=$port;dbname=$db", $user, $pass, [PDO::ATTR_TIMEOUT => 2]);
        exit(0);
    } catch (Throwable $e) {
        exit(1);
    }
'; do
    if [ "$attempt" -ge "$max_attempts" ]; then
        echo "Database $db_host:$db_port not reachable after $max_attempts attempts; giving up." >&2
        exit 1
    fi
    echo "Waiting for database $db_host:$db_port (attempt $attempt/$max_attempts)..."
    attempt=$((attempt + 1))
    sleep 2
done
echo "Database $db_host:$db_port is reachable."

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
