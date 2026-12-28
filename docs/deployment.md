# Deployment (frontends)

Nothing is deployed without the owner's approval. Backend deployment is in the root [README.md](../README.md).

## Targets
| Target | Build | Run |
| --- | --- | --- |
| Cloudflare Workers (recommended) | `pnpm cf:build` in the app folder | `pnpm cf:preview` locally; `wrangler deploy --config deploy/cloudflare/wrangler.jsonc` to deploy |
| Standard Node server | `pnpm build:node` | `pnpm start:node` (standalone output in `.next/standalone`; `build:node` also copies `.next/static` and `public` next to `server.js`, see [DECISIONS.md](DECISIONS.md) D-03) |

Cloudflare code lives only in `niche-*/deploy/cloudflare/` (`open-next.config.ts`, `wrangler.jsonc`) and the `@opennextjs/cloudflare` dev dependency. App code is plain Next.js, so changing host means changing only that folder.

## OpenNext or vinext
| | OpenNext (`@opennextjs/cloudflare`) | vinext |
| --- | --- | --- |
| How | Adapts the output of the official `next build` to Workers | Vite plugin that reimplements the Next.js API; never calls `next build` |
| Behaviour | Same as Next.js, because it runs the real build | Can differ in edge cases; needs `vinext check` and route tests |
| Exit to another host | Trivial: same `next build` | Keep `next build` working as the exit |
| Status (web search, Cloudflare blog and docs) | Cloudflare now positions it for existing apps | Cloudflare now recommends it for new apps; announced Feb 2026, newer |

Decision: OpenNext, approved by the owner. Reasons: it keeps the standard `next build` and Node build identical to what ships on Cloudflare, so the host stays easy to change, and `pnpm cf:build` was verified here. Cloudflare's docs now favour vinext for new apps, so revisit it before launch: run its compatibility check against both apps and the Playwright suite, then switch only `deploy/cloudflare/` if it passes.

## Environments
| Env | File | Backend | Mocks |
| --- | --- | --- | --- |
| mock | `.env.mock.example` (used as is) | none | yes, mock build only |
| dev | `.env.dev` (from `.env.dev.example`) | real dev backend | no |
| prod | `.env.prod` (from `.env.prod.example`) | real prod backend | no |

`NEXT_PUBLIC_*` values are inlined at build time, so build once per environment. They are public: never put a secret in them.

## Domains, cookies and CORS
Subdomains of one domain, taken from env (no domain in code): `store.<domain>` (customer), `admin.<domain>` (admin), `api.<domain>` (backend).
- Frontends: `NEXT_PUBLIC_SITE_URL=https://store.<domain>` or `https://admin.<domain>`, `NEXT_PUBLIC_API_BASE_URL=https://api.<domain>`.
- Backend `CORS_ORIGINS`: exactly the two frontend origins, comma separated, no wildcard. The client sends `credentials: 'include'`.
- Backend cookies: `COOKIE_SECURE=true`. The refresh cookies (`customer_rt`, `admin_rt`) are httpOnly and scoped by path. Store, admin and api share the registrable domain, so they are same-site: keep `COOKIE_SAME_SITE=lax` (or `strict`); `none` is only needed for different registrable domains. `COOKIE_DOMAIN` can stay unset (the cookie belongs to `api.<domain>`).
- Access tokens live in memory only; nothing is stored in `localStorage`.
- Cloudflare: proxy the three hostnames, set SSL to Full (strict), and exclude HTML and API responses from caching.

## Backend production settings
See [../niche-backend/PRODUCTION.md](../niche-backend/PRODUCTION.md). Behind a proxy or Cloudflare set `TRUST_PROXY` so rate limits see client IPs, and set `SWAGGER_ENABLED=false` in production.

## Revalidation after admin changes
- Customer app: set `REVALIDATE_SECRET` (min 16 characters). Backend: set `REVALIDATE_URL=https://<store domain>/api/revalidate` and the same `REVALIDATE_SECRET`; unset URL disables it.
- Node with several instances: the call must reach every instance. Cloudflare (OpenNext) has no tag cache binding configured yet, so the 60 s expiry is the freshness guarantee there; add an incremental/tag cache binding in `niche-customer/deploy/cloudflare/` for instant invalidation.
