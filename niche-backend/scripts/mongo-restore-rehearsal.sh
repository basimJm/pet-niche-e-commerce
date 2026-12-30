#!/usr/bin/env bash
# Restore rehearsal on this machine: starts two throwaway single-node replica sets with a keyfile and auth (the production
# shape) on ports 27090 and 27091, writes data while mongo-backup.sh dumps the first one, restores the archive into the
# second one with mongo-restore.sh and checks that the data is complete and consistent. Touches nothing else:
# everything lives in .data/restore-rehearsal and only the processes started here are stopped.
# Usage: scripts/mongo-restore-rehearsal.sh      (needs mongod, mongosh, mongodump, mongorestore, openssl)
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
WORK=".data/restore-rehearsal"
SRC_PORT="${SRC_PORT:-27090}"
DST_PORT="${DST_PORT:-27091}"
PASS="rehearsal-only-password"
PIDS=()
cleanup() {
  for pid in "${PIDS[@]:-}"; do [ -n "$pid" ] && kill "$pid" 2>/dev/null || true; done
  wait 2>/dev/null || true
  rm -rf "$WORK"
}
trap cleanup EXIT; trap 'tail -3 "$WORK/dst/mongod.log" | cut -c1-400 >&2' ERR
rm -rf "$WORK"
mkdir -p "$WORK/src" "$WORK/dst" "$WORK/backups"

openssl rand -base64 756 >"$WORK/keyfile"
chmod 400 "$WORK/keyfile"

start_node() { # dir port [secured: 1 = keyfile + auth]
  local sec=(); [ "${3:-1}" = 1 ] && sec=(--keyFile "$WORK/keyfile" --auth)
  mongod --dbpath "$1" --port "$2" --bind_ip 127.0.0.1 --replSet rehearsal ${sec[@]+"${sec[@]}"} \
    --logpath "$1/mongod.log" >/dev/null 2>&1 &
  PIDS+=("$!")
  for _ in $(seq 1 30); do
    mongosh --quiet --port "$2" --eval 'db.runCommand({ping:1}).ok' >/dev/null 2>&1 && return 0
    sleep 1
  done
  echo "mongod on $2 did not start" >&2; tail -2 "$1/mongod.log" | cut -c1-600 >&2
  exit 1
}

init_node() { # port
  mongosh --quiet --port "$1" --eval "rs.initiate({_id:'rehearsal',members:[{_id:0,host:'127.0.0.1:$1'}]})" >/dev/null
  for _ in $(seq 1 30); do
    [ "$(mongosh --quiet --port "$1" --eval 'db.hello().isWritablePrimary')" = "true" ] && break
    sleep 1
  done
  mongosh --quiet --port "$1" admin --eval "db.createUser({user:'root',pwd:'$PASS',roles:['root']})" >/dev/null
}

start_node "$WORK/src" "$SRC_PORT"
init_node "$SRC_PORT"
# The restore target starts WITHOUT auth (users come back inside the archive), like the documented procedure.
start_node "$WORK/dst" "$DST_PORT" 0
mongosh --quiet --port "$DST_PORT" --eval "rs.initiate({_id:'rehearsal',members:[{_id:0,host:'127.0.0.1:$DST_PORT'}]})" >/dev/null
for _ in $(seq 1 30); do
  [ "$(mongosh --quiet --port "$DST_PORT" --eval 'db.hello().isWritablePrimary')" = "true" ] && break
  sleep 1
done

# secret-scan:allow throwaway local rehearsal nodes, random password
SRC_URI="mongodb://root:$PASS@127.0.0.1:$SRC_PORT/?replicaSet=rehearsal&authSource=admin"
DST_OPEN_URI="mongodb://127.0.0.1:$DST_PORT/?replicaSet=rehearsal"
DST_URI="mongodb://root:$PASS@127.0.0.1:$DST_PORT/?replicaSet=rehearsal&authSource=admin"  # secret-scan:allow

mongosh --quiet "$SRC_URI" --eval '
  const c = db.getSiblingDB("niche_rehearsal").orders;
  c.insertMany(Array.from({length: 2000}, (_, i) => ({ seq: i + 1, note: "x".repeat(200) })));
  c.createIndex({ seq: 1 }, { unique: true });' >/dev/null

# A writer keeps inserting while the dump runs: the oplog makes the archive a consistent point in time.
mongosh --quiet "$SRC_URI" --eval '
  const c = db.getSiblingDB("niche_rehearsal").orders;
  for (let i = 2001; i <= 12000; i++) { c.insertOne({ seq: i, note: "y".repeat(200) }); }' >/dev/null &
WRITER=$!

sleep 2
MONGODB_BACKUP_URI="$SRC_URI" BACKUP_DIR="$WORK/backups" BACKUP_ALLOW_LOCAL_ONLY=true scripts/mongo-backup.sh
wait "$WRITER"
ARCHIVE="$(ls "$WORK"/backups/mongo-*.archive.gz | head -1)"

CONFIRM_RESTORE=yes MONGODB_RESTORE_URI="$DST_OPEN_URI" scripts/mongo-restore.sh "$ARCHIVE"

# Refusal check: without the confirmation nothing may run.
if MONGODB_RESTORE_URI="$DST_OPEN_URI" scripts/mongo-restore.sh "$ARCHIVE" >/dev/null 2>&1; then
  echo "FAIL: restore ran without CONFIRM_RESTORE" >&2
  exit 1
fi

# Restart the restored node with the production settings: the root user must come from the archive.
kill "${PIDS[1]}"; wait "${PIDS[1]}" 2>/dev/null || true
start_node "$WORK/dst" "$DST_PORT" 1 2>/dev/null
for _ in $(seq 1 30); do
  [ "$(mongosh --quiet "$DST_URI" --eval 'db.hello().isWritablePrimary' 2>/dev/null)" = "true" ] && break
  sleep 1
done

RESULT="$(mongosh --quiet "$DST_URI" --eval '
  const c = db.getSiblingDB("niche_rehearsal").orders;
  const n = c.countDocuments();
  const last = c.find().sort({ seq: -1 }).limit(1).next().seq;
  const indexes = c.getIndexes().filter((i) => i.unique).length;
  // A consistent point in time has no holes: every seq from 1 to the last one is present.
  const contiguous = n === last;
  // Transactions need a working replica set after the restore.
  const session = db.getMongo().startSession();
  session.startTransaction();
  session.getDatabase("niche_rehearsal").orders.insertOne({ seq: 999999 });
  session.abortTransaction();
  print(JSON.stringify({ n, last, contiguous, uniqueIndexes: indexes }));')"
echo "$RESULT"
node -e '
  const r = JSON.parse(process.argv[1]);
  if (!r.contiguous || r.n < 2000 || r.uniqueIndexes < 1) { console.error("FAIL: restored data is not consistent"); process.exit(1); }
  console.log("restore rehearsal OK: " + r.n + " documents, no holes, unique index restored, transactions work");
' "$RESULT"
