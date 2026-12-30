#!/bin/sh
# Starts the cloud container. Persistent data: the volume, plus PostgreSQL when DATABASE_URL is set.
set -eu

if [ "$(id -u)" = 0 ]; then
  data="${RAILWAY_VOLUME_MOUNT_PATH:-${DATA_DIR:-}}"
  if [ -z "$data" ] && [ -z "${DATABASE_URL:-}" ]; then
    echo 'STOPPED: no volume is attached, so every account and project would be lost at the next deploy.' >&2
    echo 'Attach a volume to this service with mount path /data, then deploy again.' >&2
    exit 1
  fi
  if [ -z "$data" ]; then
    echo 'WARNING: no volume is attached. Uploaded PDF files will be lost at the next deploy.' >&2
    data=/tmp/geekcalculus-data
  fi
  mkdir -p "$data/private"
  chown -R www-data:www-data "$data"
  export DATA_DIR="$data" HOME=/tmp
  exec setpriv --reuid=www-data --regid=www-data --init-groups sh "$0"
fi

umask 077
cd /app/backend/laravel
ln -sfn "$DATA_DIR/private" storage/app/private

if [ -n "${DATABASE_URL:-}" ]; then
  export DB_CONNECTION=pgsql DB_URL="$DATABASE_URL"
else
  export DB_CONNECTION=sqlite DB_DATABASE="$DATA_DIR/database.sqlite"
  [ -f "$DB_DATABASE" ] || : > "$DB_DATABASE"
fi

# A key kept with the data survives deploys; an APP_KEY variable still wins.
if [ -z "${APP_KEY:-}" ]; then
  [ -s "$DATA_DIR/app.key" ] || php artisan key:generate --show --no-ansi > "$DATA_DIR/app.key"
  APP_KEY="$(cat "$DATA_DIR/app.key")"
  export APP_KEY
fi
if [ -n "${RAILWAY_PUBLIC_DOMAIN:-}" ]; then
  export APP_URL="${APP_URL:-https://$RAILWAY_PUBLIC_DOMAIN}"
fi

php artisan migrate --seed --force --no-interaction

(
  cd /app/engineering
  while :; do
    /opt/engine/bin/python -m uvicorn structural_engine.sectional_properties.api.main:app \
      --host 127.0.0.1 --port 8001 --no-access-log || true
    echo 'Section engine stopped; restarting.' >&2
    sleep 2
  done
) &

exec frankenphp run --config /app/docker/cloud/Caddyfile
