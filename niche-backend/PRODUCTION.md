# Backend production checklist

The server refuses to start in `NODE_ENV=production` when a rule below marked (enforced) is broken (`src/shared/config/env.schema.ts`). Full variable list: `.env.example`.

## Environment
| Variable | Production value |
|---|---|
| `NODE_ENV` | `production` |
| `MONGODB_URI` | A replica set (transactions need it) and its own database, never the dev or test one. `MONGODB_REQUIRE_REPLICA_SET=true`. |
| `REDIS_URL` | Private Redis, protected by a password or network rules. |
| `TYPESENSE_API_KEY`, `TYPESENSE_HOST` | A real key, not the `change-me` placeholder (enforced). Use a unique `TYPESENSE_COLLECTION_PREFIX` per environment. |
| `CUSTOMER_JWT_SECRET`, `CUSTOMER_REFRESH_SECRET`, `ADMIN_JWT_SECRET`, `ADMIN_REFRESH_SECRET`, `REGISTRATION_JWT_SECRET`, `OTP_HASH_SECRET` | Six different random values of 32+ characters (`openssl rand -hex 32`). Placeholders are refused (enforced). |
| `OTP_FIXED_CODE_ENABLED` | `false` (enforced). Real OTP needs `ARQAM_BASE_URL` and `ARQAM_API_KEY`. |
| `MAIL_DRIVER` | `smtp` with `SMTP_*` set (enforced); `ADMIN_ALERT_EMAIL` and `ADMIN_ORDER_EMAIL` set (alert email enforced). |
| `STORAGE_DRIVER` | `r2` with `R2_*` (enforced); `MEDIA_PUBLIC_BASE_URL` is the public media domain. `CLOUDFLARE_ZONE_ID` and `CLOUDFLARE_API_TOKEN` are required for cache purge (enforced). |
| `ADMIN_SEED_EMAIL`, `ADMIN_SEED_PASSWORD` | Used once by `npm run seed:admin`; a `change-me` password is refused in production. Change the password after the first login and remove both variables from the server. |
| `SWAGGER_ENABLED` | Unset means `false` in production (`true` elsewhere). Set `true` only if the owner wants the interactive docs public. |
| `REVALIDATE_URL`, `REVALIDATE_SECRET` | Optional. The customer app's revalidate endpoint (https, enforced in production) and its shared secret (16+ chars, same value as the customer app's `REVALIDATE_SECRET`). Unset URL disables the feature. See Frontend revalidation. |
| `LOG_PRETTY` | `false` (enforced). `LOG_LEVEL=info`. |

## Domains, cookies and CORS
- `CORS_ORIGINS`: exactly the customer and admin origins (`https://store.<domain>,https://admin.<domain>`). No wildcard (enforced).
- `COOKIE_SECURE`: leave unset or `true`; `false` is refused (enforced). Refresh cookies are httpOnly and path-scoped to `/api/v1/<audience>/auth`.
- `COOKIE_SAME_SITE=lax` for subdomains of one registrable domain; `none` only for different domains. State-changing cookie routes (refresh, logout) also check the request origin against `CORS_ORIGINS`.
- `COOKIE_DOMAIN`: unset (the cookie belongs to `api.<domain>`).
- `TRUST_PROXY`: the number of proxies in front of the API (for example `1` behind one load balancer; Cloudflare plus a proxy is usually `2`). With the default `false` every client looks like the proxy's IP and the rate limits apply to all users together.
- **Cloudflare client IP.** Rate limits key on the client IP, so the API must see the real one. The default (`TRUST_PROXY=false`, `TRUSTED_PROXY_MODE=none`) uses the TCP peer and ignores `X-Forwarded-For` and `CF-Connecting-IP`, so a client cannot spoof its way past a limit (but behind a proxy all users then share one IP). Setup behind Cloudflare plus your own proxy/load balancer: set `TRUSTED_PROXY_MODE=cloudflare` and `TRUSTED_PROXY_CIDRS` to the address range(s) of the hop that connects to the API (the load balancer, private ranges such as `10.0.0.0/8`, or Cloudflare's published ranges if Cloudflare connects directly). The API then uses `CF-Connecting-IP` only when the TCP peer is inside those CIDRs; from any other peer the header is ignored. Do not list ranges that clients can reach directly, and firewall the API so only the proxy can connect. Without Cloudflare, use `TRUST_PROXY=<hops>` (Express reads the last trusted hop of `X-Forwarded-For`).
- Serve only over HTTPS; terminate TLS at Cloudflare or the proxy and forward the original protocol.

## MongoDB (one production server)
One server means a **single-node replica set** (`rs0` with one member): it gives the transactions the API needs. More members only help when they run on other machines; three members on one host add no safety. Durability comes from backups, not from members.

Server setup (`/etc/mongod.conf`):
```yaml
net: { bindIp: 127.0.0.1, port: 27017 }      # never expose it; the API runs on the same host
security: { authorization: enabled, keyFile: /etc/mongo/keyfile }
replication: { replSetName: rs0 }
```
- Keyfile: `openssl rand -base64 756 > /etc/mongo/keyfile && chmod 400 /etc/mongo/keyfile && chown mongodb: /etc/mongo/keyfile` (a keyfile is required for auth with a replica set).
- First start: run `mongosh --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"127.0.0.1:27017"}]})'`, then create a `root` user (localhost exception) and an application user with `readWrite` on the app database only. The API uses `MONGODB_URI=mongodb://app:...@127.0.0.1:27017/niche?replicaSet=rs0&authSource=niche`. <!-- secret-scan:allow documentation placeholder -->
- Auto restart: run it under systemd with `Restart=always` (the packaged `mongod.service` does; check `systemctl is-enabled mongod`) and `LimitNOFILE` raised as the MongoDB docs advise.

Backups (daily, off the server, with the oplog):
- `scripts/mongo-backup.sh` runs `mongodump --oplog --gzip --archive`, writes a `.sha256`, then runs `BACKUP_OFFSITE_CMD` (for example `rclone copy "$BACKUP_FILE" r2:niche-backups/mongo/`). It fails if no off-server command is set (unless `BACKUP_ALLOW_LOCAL_ONLY=true`, for rehearsals only), and deletes local archives older than `BACKUP_RETENTION_DAYS` (default 3). Env: `MONGODB_BACKUP_URI` (a user with the `backup` role), `BACKUP_DIR`.
- Cron example: `15 3 * * * cd /srv/niche/niche-backend && MONGODB_BACKUP_URI=... BACKUP_DIR=/var/backups/niche BACKUP_OFFSITE_CMD='rclone copy "$BACKUP_FILE" r2:niche-backups/mongo/' scripts/mongo-backup.sh >> /var/log/niche-backup.log 2>&1`. Alert on a non-zero exit or a missing daily file. Keep the off-server copies for at least 14 days, protected by a different credential than the server's.
- The dump is consistent at a point in time because of `--oplog`; the daily loss window is up to 24 hours.

Restore (tested, see below):
1. Stop the API. Stop `mongod`, move the old data directory aside, and start an empty `mongod` **without** `authorization`/`keyFile` but with the same `--replSet rs0` and `--bind_ip 127.0.0.1` (the archive contains the users, and `--oplogReplay` cannot be used with namespace filters).
2. `rs.initiate(...)` on it, then `CONFIRM_RESTORE=yes MONGODB_RESTORE_URI='mongodb://127.0.0.1:27017/?replicaSet=rs0' scripts/mongo-restore.sh <archive.gz>`.
3. Restart `mongod` with the normal config (auth and keyfile on); the users come back from the archive.
4. Start the API, run `npm run search:reindex` (Typesense is rebuilt from MongoDB and is not backed up), check `GET /api/v1/health/ready`, and let the outbox sweeper re-send pending events.

Rehearsal: `scripts/mongo-restore-rehearsal.sh` does steps 1-3 on throwaway local mongods (ports 27090/27091, folder `.data/restore-rehearsal`) with keyfile and auth, writes data while the dump runs, restores into the second node and checks: no missing documents (consistent oplog replay), unique index restored, transactions work, and that the restore refuses without `CONFIRM_RESTORE=yes`. Run it again after any change to the scripts or a MongoDB upgrade, and rehearse a real restore from the off-server copy on a spare machine before launch and every quarter.

## Secrets
- No secret is committed: `.env` is git-ignored; `.env.example` holds placeholders only. Store real values in the host's secret manager.
- Rotate on suspicion of leak. Changing a JWT or refresh secret logs everyone out.
- The seeded dev data (`seed:dev-data`) refuses to run in production; never run it against the production database.

## Frontend revalidation
When `REVALIDATE_URL` is set, changes to banners, categories, products and pages write a `frontend.revalidate` outbox event. The outbox worker sends `POST <REVALIDATE_URL>` with header `x-revalidate-secret: <REVALIDATE_SECRET>` and no body (expected: `200 {revalidated:true}`; `403` bad secret; `503` unconfigured). It never blocks or fails the admin request. Failures are retried by the outbox; after `REVALIDATE_MAX_ATTEMPTS` (default 5) the event is marked failed and shows in the admin outbox. `REVALIDATE_TIMEOUT_MS` (default 5000) limits each call; redirects are refused. The secret is never logged. Several events in one batch share one call.

## Before the first release
1. `npm run build`, then `node dist/main.js` starts without validation errors.
2. `npm run seed:admin`, log in at the admin panel, change the password.
3. `npm run search:reindex` once if Typesense is new.
4. Check `GET /api/v1/health`, then the customer catalog.
5. Schedule the daily off-server backup and rehearse a restore from the off-server copy (see MongoDB above).

## Known risks to decide on
- If Redis is down, OTP, login, refresh and order-creation routes fail closed with `503 SERVICE_UNAVAILABLE` regardless of settings; other routes skip rate limits while `RATE_LIMIT_FAIL_OPEN=true` (default). Set it to `false` to fail closed everywhere.
- Page Markdown is validated server side (no raw HTML tags, no `javascript:`, `vbscript:` or `data:` links) but the frontends must still render it safely.
