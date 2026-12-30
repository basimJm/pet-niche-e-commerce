#!/usr/bin/env bash
# Restores an archive made by mongo-backup.sh (replaying the oplog, so the result is the state at the end of the dump).
# Usage: CONFIRM_RESTORE=yes MONGODB_RESTORE_URI=... scripts/mongo-restore.sh <archive.gz>
#
# Env:
#   MONGODB_RESTORE_URI  required. The TARGET server, e.g. mongodb://127.0.0.1:27017/?replicaSet=rs0 (no credentials when started without --auth).
#   CONFIRM_RESTORE=yes  required. Existing collections of the dumped databases are DROPPED first (--drop).
# The archive includes the users (admin database) and --oplogReplay cannot be combined with namespace filters, so restore into a
# mongod started WITHOUT --auth (bind 127.0.0.1, no keyFile, same --replSet name), then restart it with the normal config:
# the root/app users come back from the archive. See PRODUCTION.md.
# Verifies the .sha256 file next to the archive when it exists. Stop the API before restoring, start it afterwards,
# then run `npm run search:reindex` (Typesense is rebuilt from MongoDB, it is not part of the backup).
set -euo pipefail

ARCHIVE="${1:?usage: mongo-restore.sh <archive.gz>}"
: "${MONGODB_RESTORE_URI:?set MONGODB_RESTORE_URI}"
[ -f "$ARCHIVE" ] || { echo "no such archive: $ARCHIVE" >&2; exit 2; }
if [ "${CONFIRM_RESTORE:-}" != "yes" ]; then
  echo "refusing to restore: this drops the existing data of the target. Set CONFIRM_RESTORE=yes" >&2
  exit 2
fi

if [ -f "$ARCHIVE.sha256" ]; then
  (cd "$(dirname "$ARCHIVE")" && shasum -a 256 -c "$(basename "$ARCHIVE").sha256")
fi

mongorestore --uri="$MONGODB_RESTORE_URI" --gzip --archive="$ARCHIVE" --oplogReplay --drop
echo "restore ok from $ARCHIVE. Next: start the API, run 'npm run search:reindex', check /api/v1/health/ready."
