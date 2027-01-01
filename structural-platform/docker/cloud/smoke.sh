#!/usr/bin/env bash
# Checks the built cloud image with disposable data: smoke.sh sqlite|pgsql
set -euo pipefail
mode="$1" image="${IMAGE:-geekcalculus-cloud}" name="gc-smoke-$1" base=http://127.0.0.1:18080
email=admin@example.com password="$(openssl rand -hex 12)" jar="$(mktemp)"
cleanup() { docker rm -f "$name" "$name-db" >/dev/null 2>&1 || true; docker volume rm "$name" >/dev/null 2>&1 || true; docker network rm "$name" >/dev/null 2>&1 || true; }
trap 'status=$?; [ $status = 0 ] || docker logs "$name" 2>&1 | tail -80; cleanup; exit $status' EXIT
cleanup
docker network create "$name" >/dev/null
docker volume create "$name" >/dev/null
extra=()
if [ "$mode" = pgsql ]; then
  docker run -d --name "$name-db" --network "$name" -e POSTGRES_PASSWORD=smoke postgres:17-alpine >/dev/null
  for _ in $(seq 30); do docker exec "$name-db" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1 && break; sleep 1; done
  extra=(-e "DATABASE_URL=postgresql://postgres:smoke@$name-db:5432/postgres")
fi

start() {
  docker rm -f "$name" >/dev/null 2>&1 || true
  # The session cookie is Secure; the smoke test speaks plain HTTP, so it is relaxed here only.
  docker run -d --name "$name" --network "$name" --memory 512m --memory-swap 512m -p 127.0.0.1:18080:8080 \
    -v "$name:/data" -e RAILWAY_VOLUME_MOUNT_PATH=/data -e SESSION_SECURE_COOKIE=false \
    -e BOOTSTRAP_ADMIN_EMAIL="$email" -e BOOTSTRAP_ADMIN_PASSWORD="$password" "${extra[@]}" "$image" >/dev/null
  for _ in $(seq 60); do curl -fsS "$base/api/health" >/dev/null 2>&1 && return; sleep 1; done
  echo 'Not healthy after 60 s' >&2; return 1
}
api() { curl -fsS -b "$jar" -c "$jar" -H 'Accept: application/json' "$@"; }
token() { api "$base/api/auth/csrf" | jq -r .csrf_token; }

start
curl -fsS "$base/" | grep -q '<div id="app"'
[ "$(curl -s -o /dev/null -w '%{http_code}' -H 'Accept: application/json' "$base/api/projects")" = 401 ]
api -H "X-CSRF-TOKEN: $(token)" --json "{\"email\":\"$email\",\"password\":\"$password\"}" "$base/api/auth/login" | jq -e '.data.role == "admin"'
for _ in $(seq 20); do docker exec "$name" /opt/engine/bin/python -c "import urllib.request as u; u.urlopen('http://127.0.0.1:8001/health')" 2>/dev/null && break; sleep 1; done
api -H "X-CSRF-TOKEN: $(token)" --json '{"geometry":{"type":"rectangle","geometry_variant":"solid","dimensions":{"width":200,"height":400}},"units":"mm"}' \
  "$base/api/v1/sections/calculate" | grep -q '80000'
printf '%%PDF-1.4\n%%%%EOF\n' > /tmp/note.pdf
api -H "X-CSRF-TOKEN: $(token)" -F title=Smoke -F file=@/tmp/note.pdf "$base/api/v1/personal-pdf-notes" | jq -e .data.id
# The material library is seeded, and a backup of one server loads on another through the admin API.
seeded="$(jq '.materials | length' "$(dirname "$0")/../../database/seeds/materials.json")"
api "$base/api/library/export" | jq -c '{mode: "overwrite", archive: .data}' > /tmp/library.json
[ "$(jq '.archive.materials | length' /tmp/library.json)" = "$seeded" ]
api -H "X-CSRF-TOKEN: $(token)" --json @/tmp/library.json "$base/api/library/import" | jq -e ".data.created == 0 and .data.updated > $seeded"
docker exec "$name" grep -q "^Uid:[[:space:]]*33" /proc/1/status
docker stats --no-stream --format '{{.Name}} {{.MemUsage}}'

# A new container on the same data keeps the session, the account and the file.
start
api "$base/api/auth/me" | jq -e '.data.role == "admin"'
id="$(api "$base/api/v1/personal-pdf-notes" | jq -r '.data[0].id')"
api "$base/api/v1/personal-pdf-notes/$id/file" | cmp - /tmp/note.pdf
echo "Cloud image passed with $mode"
