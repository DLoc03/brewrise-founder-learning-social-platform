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

# Migrations are idempotent (every create/column/index is guarded), so a
# first boot interrupted mid-migration re-runs to completion on the next
# start instead of looping on "table already exists". Retry a bounded
# number of times for transient database hiccups, then fail loudly with
# a non-zero exit; compose restarts on failure only a bounded number of
# times so a real defect surfaces in the logs instead of crash-looping.
migrate_attempt=1
migrate_max=5
until php artisan migrate --force; do
    if [ "$migrate_attempt" -ge "$migrate_max" ]; then
        echo "Migrations failed after $migrate_max attempts; giving up. See errors above." >&2
        exit 1
    fi
    echo "Migration attempt $migrate_attempt/$migrate_max failed; retrying in 3s..."
    migrate_attempt=$((migrate_attempt + 1))
    sleep 3
done
echo "Migrations complete."

# Seed sample data when the database is empty or a previous first boot
# died mid-seed (sample sentinel rows missing). The seeder is idempotent
# (updateOrCreate/firstOrCreate throughout), and a fully seeded database
# is left untouched so restarts never reset acceptance data.
needs_seed="$(php artisan tinker --execute="
    echo (App\\Models\\User::count() === 0
        || App\\Models\\Organization::count() === 0
        || App\\Models\\LearningPath::count() === 0
        || App\\Models\\Project::count() === 0
        || App\\Models\\BadgeDefinition::count() === 0) ? 'yes' : 'no';
" 2>/dev/null | tail -n 1 | tr -dc 'a-z')"
if [ "$needs_seed" != "no" ]; then
    echo "Seeding sample data (empty or partially seeded database)..."
    seed_attempt=1
    until php artisan db:seed --force; do
        if [ "$seed_attempt" -ge 3 ]; then
            echo "Seeding failed after 3 attempts; giving up. See errors above." >&2
            exit 1
        fi
        echo "Seed attempt $seed_attempt/3 failed; retrying in 3s..."
        seed_attempt=$((seed_attempt + 1))
        sleep 3
    done
    echo "Seeding complete."
else
    echo "Sample data already present; skipping seed."
fi

# Cache framework configuration/routes so each request does not re-read
# every config file and route definition. Rebuilt on every container start.
php artisan config:cache
php artisan route:cache

exec php artisan serve --host=0.0.0.0 --port=8000
