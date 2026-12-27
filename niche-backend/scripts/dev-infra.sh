#!/usr/bin/env bash
# Starts local MongoDB (single-node replica set), Redis and Typesense without containers.
# Usage: scripts/dev-infra.sh start|stop|status
# Data lives in ./.data (git-ignored). Ports can be overridden via env.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA="$ROOT/.data"
MONGO_PORT="${MONGO_PORT:-27018}"
REDIS_PORT="${REDIS_PORT:-6380}"
REPLICA_SET="${MONGO_REPLICA_SET:-rs0}"
TYPESENSE_PORT="${TYPESENSE_PORT:-8108}"
TYPESENSE_API_KEY="${TYPESENSE_API_KEY:-dev-typesense-key}"

start_mongo() {
  mkdir -p "$DATA/mongo"
  if mongosh --quiet --port "$MONGO_PORT" --eval 'db.hello().ok' >/dev/null 2>&1; then
    echo "mongod already running on $MONGO_PORT"
  else
    # --fork is unsupported on macOS, so background the process ourselves.
    nohup mongod --dbpath "$DATA/mongo" --port "$MONGO_PORT" --bind_ip 127.0.0.1 \
      --replSet "$REPLICA_SET" >"$DATA/mongo.log" 2>&1 &
    echo $! >"$DATA/mongo.pid"
    for _ in $(seq 1 30); do
      mongosh --quiet --port "$MONGO_PORT" --eval 'db.hello().ok' >/dev/null 2>&1 && break
      sleep 1
    done
    echo "mongod started on $MONGO_PORT"
  fi
  # rs.initiate is a no-op error when already initiated, so ignore that case.
  mongosh --quiet --port "$MONGO_PORT" --eval "
    try { rs.status().ok } catch (e) {
      rs.initiate({ _id: '$REPLICA_SET', members: [{ _id: 0, host: '127.0.0.1:$MONGO_PORT' }] });
    }" >/dev/null
  for _ in $(seq 1 30); do
    if mongosh --quiet --port "$MONGO_PORT" --eval 'db.hello().isWritablePrimary' 2>/dev/null | grep -q true; then
      echo "replica set $REPLICA_SET is primary"
      return
    fi
    sleep 1
  done
  echo "replica set did not become primary in time" >&2
  exit 1
}

start_redis() {
  mkdir -p "$DATA/redis"
  if redis-cli -p "$REDIS_PORT" ping >/dev/null 2>&1; then
    echo "redis already running on $REDIS_PORT"
  else
    redis-server --port "$REDIS_PORT" --bind 127.0.0.1 --dir "$DATA/redis" --daemonize yes \
      --logfile "$DATA/redis.log" --pidfile "$DATA/redis.pid" >/dev/null
    echo "redis started on $REDIS_PORT"
  fi
}

start_typesense() {
  local bin
  bin="$(command -v typesense-server || true)"
  # The pinned Homebrew formula is keg-only, so it is not on PATH.
  if [ -z "$bin" ] && command -v brew >/dev/null 2>&1; then
    bin="$(ls "$(brew --cellar)"/typesense-server@30.1/*/bin/typesense-server 2>/dev/null | head -n 1 || true)"
  fi
  if [ -z "$bin" ]; then
    echo "typesense-server not found: brew install typesense/tap/typesense-server@30.1 (see README)" >&2
    exit 1
  fi
  mkdir -p "$DATA/typesense"
  if curl -sf "http://127.0.0.1:$TYPESENSE_PORT/health" >/dev/null 2>&1; then
    echo "typesense already running on $TYPESENSE_PORT"
    return
  fi
  nohup "$bin" --data-dir "$DATA/typesense" --api-key "$TYPESENSE_API_KEY" --api-address 127.0.0.1 \
    --api-port "$TYPESENSE_PORT" --enable-cors >"$DATA/typesense.log" 2>&1 &
  echo $! >"$DATA/typesense.pid"
  for _ in $(seq 1 30); do
    curl -sf "http://127.0.0.1:$TYPESENSE_PORT/health" >/dev/null 2>&1 && { echo "typesense started on $TYPESENSE_PORT"; return; }
    sleep 1
  done
  echo "typesense did not become healthy in time" >&2
  exit 1
}

stop_all() {
  if [ -f "$DATA/mongo.pid" ]; then kill "$(cat "$DATA/mongo.pid")" 2>/dev/null || true; fi
  if [ -f "$DATA/redis.pid" ]; then kill "$(cat "$DATA/redis.pid")" 2>/dev/null || true; fi
  if [ -f "$DATA/typesense.pid" ]; then kill "$(cat "$DATA/typesense.pid")" 2>/dev/null || true; fi
  echo "stopped"
}

status() {
  mongosh --quiet --port "$MONGO_PORT" --eval 'db.hello().isWritablePrimary' 2>/dev/null | sed 's/^/mongo primary: /' || echo "mongo: down"
  redis-cli -p "$REDIS_PORT" ping 2>/dev/null | sed 's/^/redis: /' || echo "redis: down"
  curl -sf "http://127.0.0.1:$TYPESENSE_PORT/health" 2>/dev/null | sed 's/^/typesense: /' || echo "typesense: down"
}

case "${1:-}" in
  start) start_mongo; start_redis; start_typesense ;;
  stop) stop_all ;;
  status) status ;;
  *) echo "usage: $0 start|stop|status" >&2; exit 1 ;;
esac
