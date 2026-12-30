#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [ ! -s backend/laravel/database/database.sqlite ]; then
  echo 'Existing SQLite database missing. Run bash scripts/setup.sh and start the backend first.' >&2
  exit 1
fi
export LOCAL_UID="${LOCAL_UID:-$(id -u)}"
export LOCAL_GID="${LOCAL_GID:-$(id -g)}"
mkdir -p backend/laravel/storage/app/private/database-backups
chmod 700 backend/laravel/storage/app/private/database-backups
# The UI can edit accounts and roles, so it always needs a password. Create one on first use.
if [ -z "${DB_TOOLS_PASSWORD:-}" ] && ! grep -Eq '^DB_TOOLS_PASSWORD=.+' .env 2>/dev/null; then
  password="$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')"
  printf '\nDB_TOOLS_PASSWORD=%s\n' "$password" >> .env
  echo 'Created DB_TOOLS_PASSWORD in structural-platform/.env. Use it to sign in to the database UI.'
fi
docker compose -f compose.db-tools.yaml up -d --wait
printf 'SQLite Web ready on loopback port %s. Startup backup saved under storage/app/private/database-backups.\n' "${DB_TOOLS_PORT:-8080}"
