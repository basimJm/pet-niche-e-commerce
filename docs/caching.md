# Caching rules (frontends)

One rule per data type. Code that fetches data must follow this table; the customer gateway is `niche-customer/src/infrastructure/catalog-gateway.ts`.

| Data | Where | Rule |
| --- | --- | --- |
| Hashed assets (`/_next/static/*`) | both apps | `public, max-age=31536000, immutable` (file names change on every build) |
| HTML documents | both apps | `no-cache` (customer) and `no-store` (admin): the browser always revalidates, so a deployment shows at once and no hard refresh is needed |
| Banners, categories, static pages, sitemap | customer | Short revalidation: 60 s, tag `catalog`. The backend outbox calls `POST /api/revalidate` (header `x-revalidate-secret`; 200 revalidated, 403 wrong secret, 503 not configured) after an admin change |
| Price, stock, product cards, product detail, search, home | customer | `no-store`, rendered on request. A stale price or stock is never shown |
| Cart, orders, account, wishlist, notifications | customer | Private, never cached, never prerendered |
| Everything in the admin | admin | Private, `no-store`, `noindex`. Never cached in the browser, a CDN or Next |
| Mutations | both | After every successful mutation the UI refetches or updates the affected data (no manual refresh) |

## Why the home page is dynamic
It shows prices and stock, so it is `force-dynamic`. Banners and categories inside it keep their own 60 s tagged cache through the gateway.

## New deployments
Assets are hashed and HTML is never cached, so a new deployment is picked up on the next navigation. Detecting a deployment while a tab stays open, and reloading safely, is task C-16 (customer) and A-17 (admin).

## Rules for new code
- Choose the row above before writing a fetch. A new data type gets a new row here in the same change.
- Never put a token, user data or a price in a cached response or in a `generateStaticParams` page.
- Cloudflare: do not enable page rules or Cache Everything for HTML or `/api`; static assets only.
