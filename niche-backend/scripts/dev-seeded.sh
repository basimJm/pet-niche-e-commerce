#!/usr/bin/env bash
# Starts a dev backend on its own port and database, seeded with sample data, for frontend integration tests.
# Usage: scripts/dev-seeded.sh start|stop|status|reseed <name>      (name: customer | admin | any, with PORT and DB set)
#   customer -> port 3110, db niche_dev_seeded_customer      admin -> port 3111, db niche_dev_seeded_admin
# Env overrides: PORT, DB, TS_PREFIX, REDIS_DB (own Redis database per instance; customer 1, admin 2, others 3), CORS_ORIGINS. Infra must be running (npm run infra:start).
# It only ever stops the process whose PID it recorded (.data/dev-seeded-<port>.pid) and that still listens on its port.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
ACTION="${1:?usage: dev-seeded.sh start|stop|status|reseed customer|admin}"
NAME="${2:-}"

case "$NAME" in
  customer) PORT="${PORT:-3110}"; DB="${DB:-niche_dev_seeded_customer}"; TS_PREFIX="${TS_PREFIX:-niche_seedcust_}"; REDIS_DB="${REDIS_DB:-1}" ;;
  admin) PORT="${PORT:-3111}"; DB="${DB:-niche_dev_seeded_admin}"; TS_PREFIX="${TS_PREFIX:-niche_seedadmin_}"; REDIS_DB="${REDIS_DB:-2}" ;;
  *) : "${PORT:?set PORT (or use customer|admin)}"; : "${DB:?set DB}"; TS_PREFIX="${TS_PREFIX:-niche_seed${PORT}_}" ;;
esac

MONGO_PORT="${MONGO_PORT:-27018}"
# The BullMQ queues have no prefix: instances sharing a Redis database steal each other's search-sync jobs.
REDIS_DB="${REDIS_DB:-3}"
REDIS_BASE="${REDIS_URL:-$(grep -E '^REDIS_URL=' .env 2>/dev/null | cut -d= -f2- || true)}"
REDIS_BASE="${REDIS_BASE:-redis://127.0.0.1:6380}"
TS_URL="http://127.0.0.1:${TYPESENSE_PORT:-8108}"
TS_KEY="${TYPESENSE_API_KEY:-$(grep -E '^TYPESENSE_API_KEY=' .env 2>/dev/null | cut -d= -f2- || true)}"
TS_KEY="${TS_KEY:-dev-typesense-key}"
PID_FILE=".data/dev-seeded-${PORT}.pid"
LOG_FILE=".data/dev-seeded-${PORT}.log"
MEDIA_DIR="storage/media-${PORT}"
BASE="http://localhost:${PORT}"
mkdir -p .data

# Dev only values: relaxed OTP and rate limits so tests can log in repeatedly, no secure cookies on http.
export NODE_ENV=development
export PORT
export MONGODB_URI="mongodb://127.0.0.1:${MONGO_PORT}/${DB}?replicaSet=rs0"
export REDIS_URL="${REDIS_BASE%/}/${REDIS_DB}"
export TYPESENSE_COLLECTION_PREFIX="$TS_PREFIX"
export MEDIA_PUBLIC_BASE_URL="${BASE}/media"
export STORAGE_DRIVER=local
export STORAGE_LOCAL_DIR="$MEDIA_DIR"
export CORS_ORIGINS="${CORS_ORIGINS:-http://localhost:3000,http://localhost:3001,http://localhost:3002,http://localhost:3100,http://localhost:3101,http://localhost:3102,http://localhost:3200,http://localhost:3201}"
export COOKIE_SECURE=false
export OTP_FIXED_CODE_ENABLED=true
export OTP_FIXED_CODE=123456
export OTP_RESEND_SECONDS=1
export OTP_HOURLY_CAP_PER_PHONE=100000
export OTP_HOURLY_CAP_PER_IP=100000
export RATE_LIMIT_OTP_LIMIT=100000
export RATE_LIMIT_AUTH_LIMIT=100000
export RATE_LIMIT_ORDER_LIMIT=100000
export RATE_LIMIT_SEARCH_LIMIT=100000
export RATE_LIMIT_DEFAULT_LIMIT=1000000
export ADMIN_LOGIN_MAX_ATTEMPTS=100000

listening_pid() { lsof -ti "tcp:${PORT}" -sTCP:LISTEN 2>/dev/null | head -1 || true; }

stop_instance() {
  local pid
  pid="$(cat "$PID_FILE" 2>/dev/null || true)"
  if [ -n "$pid" ] && [ "$(listening_pid)" = "$pid" ]; then
    kill "$pid"
    for _ in $(seq 1 20); do [ -z "$(listening_pid)" ] && break; sleep 0.5; done
    echo "stopped instance on port ${PORT} (pid ${pid})"
  elif [ -n "$(listening_pid)" ]; then
    echo "port ${PORT} is used by a process this script did not start; not touching it" >&2
    exit 1
  fi
  rm -f "$PID_FILE"
}

wait_healthy() {
  for _ in $(seq 1 60); do
    if curl -fs "${BASE}/api/v1/health" >/dev/null 2>&1; then return 0; fi
    sleep 1
  done
  echo "instance on ${PORT} did not become healthy; see ${LOG_FILE}" >&2
  return 1
}

report() {
  curl -fs "${BASE}/api/v1/health" >/dev/null
  local products
  products="$(curl -fs "${BASE}/api/v1/customer/products?limit=1" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{console.log(JSON.parse(s).meta.total)})')"
  echo "ok: ${BASE}/api/v1 (db ${DB}, typesense prefix ${TS_PREFIX}, ${products} published products)"
}

wipe() {
  mongosh --quiet --port "$MONGO_PORT" "$DB" --eval 'db.dropDatabase()' >/dev/null
  rm -rf "$MEDIA_DIR"
  local names name
  names="$(curl -fs -H "X-TYPESENSE-API-KEY: ${TS_KEY}" "${TS_URL}/collections" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{for(const c of JSON.parse(s))if(c.name.startsWith(process.argv[1]))console.log(c.name)})' "$TS_PREFIX" || true)"
  for name in $names; do curl -fs -X DELETE -H "X-TYPESENSE-API-KEY: ${TS_KEY}" "${TS_URL}/collections/${name}" >/dev/null || true; done
}

start_instance() {
  if [ -n "$(listening_pid)" ]; then
    echo "port ${PORT} already in use; run '$0 stop ${NAME}' first (or reseed)" >&2
    exit 1
  fi
  npm run build >/dev/null
  node dist/seed-dev.js >"$LOG_FILE" 2>&1 || { echo "seed failed; see ${LOG_FILE}" >&2; exit 1; }
  nohup node dist/main.js >>"$LOG_FILE" 2>&1 &
  echo $! >"$PID_FILE"
  wait_healthy
  report
}

case "$ACTION" in
  start) start_instance ;;
  stop) stop_instance ;;
  status) if [ -n "$(listening_pid)" ]; then report; else echo "not running on ${PORT}"; fi ;;
  reseed) stop_instance; wipe; start_instance ;;
  *) echo "usage: $0 start|stop|status|reseed customer|admin" >&2; exit 2 ;;
esac
