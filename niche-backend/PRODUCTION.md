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
| `SWAGGER_ENABLED` | `false` unless the owner wants the interactive docs public. The default is `true`, so set it explicitly. |
| `LOG_PRETTY` | `false` (enforced). `LOG_LEVEL=info`. |

## Domains, cookies and CORS
- `CORS_ORIGINS`: exactly the customer and admin origins (`https://store.<domain>,https://admin.<domain>`). No wildcard (enforced).
- `COOKIE_SECURE`: leave unset or `true`; `false` is refused (enforced). Refresh cookies are httpOnly and path-scoped to `/api/v1/<audience>/auth`.
- `COOKIE_SAME_SITE=lax` for subdomains of one registrable domain; `none` only for different domains. State-changing cookie routes (refresh, logout) also check the request origin against `CORS_ORIGINS`.
- `COOKIE_DOMAIN`: unset (the cookie belongs to `api.<domain>`).
- `TRUST_PROXY`: the number of proxies in front of the API (for example `1` behind one load balancer; Cloudflare plus a proxy is usually `2`). With the default `false` every client looks like the proxy's IP and the rate limits apply to all users together.
- Serve only over HTTPS; terminate TLS at Cloudflare or the proxy and forward the original protocol.

## Secrets
- No secret is committed: `.env` is git-ignored; `.env.example` holds placeholders only. Store real values in the host's secret manager.
- Rotate on suspicion of leak. Changing a JWT or refresh secret logs everyone out.
- The seeded dev data (`seed:dev-data`) refuses to run in production; never run it against the production database.

## Before the first release
1. `npm run build`, then `node dist/main.js` starts without validation errors.
2. `npm run seed:admin`, log in at the admin panel, change the password.
3. `npm run search:reindex` once if Typesense is new.
4. Check `GET /api/v1/health`, then the customer catalog.
5. Back up MongoDB and test a restore (not rehearsed yet, see STATUS.md).

## Known risks to decide on
- `RATE_LIMIT_FAIL_OPEN` defaults to `true`: if Redis is down, rate limits are skipped (the API stays up). Set `false` to fail closed with `503`.
- Page Markdown is validated server side (no raw HTML tags, no `javascript:`, `vbscript:` or `data:` links) but the frontends must still render it safely.
