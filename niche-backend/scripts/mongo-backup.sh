#!/usr/bin/env bash
# Daily MongoDB backup: one consistent gzip archive of the whole instance including the oplog
# (mongodump --oplog), then a copy OFF the server. Run it from cron as a user that can read the secrets.
#
# Env:
#   MONGODB_BACKUP_URI     required. Connection string of a user with the built-in `backup` role (never the app user),
#                          for example mongodb://backup:<password>@127.0.0.1:27017/?replicaSet=rs0&authSource=admin  # secret-scan:allow placeholder
#   BACKUP_DIR             local staging folder (default ./backups). Keep it outside the web root, mode 700.
#   BACKUP_OFFSITE_CMD     required unless BACKUP_ALLOW_LOCAL_ONLY=true. A shell command that copies "$BACKUP_FILE" and
#                          "$BACKUP_FILE.sha256" to another machine or bucket, e.g.
#                          'rclone copy "$BACKUP_FILE" r2:niche-backups/mongo/ && rclone copy "$BACKUP_FILE.sha256" r2:niche-backups/mongo/'
#   BACKUP_RETENTION_DAYS  local archives older than this are deleted after a successful run (default 3). Retention
#                          of the off-server copies is configured on the storage side (lifecycle rule, 30 days or more).
#   BACKUP_ALLOW_LOCAL_ONLY=true  only for rehearsals: skip the off-server copy.
set -euo pipefail

: "${MONGODB_BACKUP_URI:?set MONGODB_BACKUP_URI}"
DIR="${BACKUP_DIR:-./backups}"
KEEP_DAYS="${BACKUP_RETENTION_DAYS:-3}"
if [ -z "${BACKUP_OFFSITE_CMD:-}" ] && [ "${BACKUP_ALLOW_LOCAL_ONLY:-}" != "true" ]; then
  echo "BACKUP_OFFSITE_CMD is not set: a backup that stays on the database server is not a backup" >&2
  exit 2
fi

umask 077
mkdir -p "$DIR"
export BACKUP_FILE="$DIR/mongo-$(date -u +%Y%m%dT%H%M%SZ).archive.gz"
trap 'rm -f "$BACKUP_FILE.partial"' EXIT

mongodump --uri="$MONGODB_BACKUP_URI" --oplog --gzip --archive="$BACKUP_FILE.partial" --quiet
[ -s "$BACKUP_FILE.partial" ] || { echo "dump is empty" >&2; exit 1; }
mv "$BACKUP_FILE.partial" "$BACKUP_FILE"
(cd "$DIR" && shasum -a 256 "$(basename "$BACKUP_FILE")" >"$(basename "$BACKUP_FILE").sha256")

if [ -n "${BACKUP_OFFSITE_CMD:-}" ]; then
  bash -c "$BACKUP_OFFSITE_CMD"
fi

find "$DIR" -name 'mongo-*.archive.gz*' -type f -mtime "+$KEEP_DAYS" -delete
echo "backup ok: $BACKUP_FILE ($(wc -c <"$BACKUP_FILE") bytes)"
