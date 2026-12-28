# Customer website (`niche-customer/`, branch `customer`)

Built on branch `customer` in this folder; shared packages change only in their own PR.

## Stack
Next.js 16 (App Router, TypeScript strict), React 19, pnpm workspace. Shared code is consumed as source from `../packages/` (`@niche/core`, `@niche/ui`, `@niche/api-client`); see [../packages/STATUS.md](../packages/STATUS.md). Vitest (100% coverage) and Playwright.

## Structure and commands
`src/domain` (types, pure rules), `src/application` (use cases and ports), `src/infrastructure` (config, brand, API gateways, mock loader), `src/presentation` (components, view models), `src/app` (routes only). UI never calls `fetch`; it goes through a gateway. Caching rules: [../docs/caching.md](../docs/caching.md). Routes under `/ar` and `/en`; listing pages sit in the `(listing)` group so the product page has no `loading.tsx` (a streamed loading boundary would turn an unknown product into a 200 instead of a 404).
Mocks: `src/mocks` is a stateful engine (cart, orders, wishlist, auth in sessionStorage) on `@niche/api-client/mocks`. Unit tests use the harness in `src/testing/{navigation,render,user}` (`renderApp`, `failWith`, `user`, `flush`). E2E helpers in `e2e/support.ts` (`text`, `signIn`, `addToCart`, `expectAccessible`); empty-state private pages sign in with `?mock=empty`.
Environments: `.env.mock.example` (used directly), `.env.dev.example`, `.env.prod.example` (copy to `.env.dev` / `.env.prod`). Mock data lives only in the mock build; `pnpm test:mock-exclusion` at the root fails otherwise.

| Command | Does |
| --- | --- |
| `pnpm dev:mock` / `pnpm dev` | local server on port 3000 (mock / real dev backend) |
| `pnpm build:mock` / `build:dev` / `build` | production build per environment |
| `pnpm build:node` + `pnpm start:node` | standalone Node server build |
| `pnpm cf:build` / `cf:preview` | OpenNext Cloudflare build and local preview (config in `deploy/cloudflare/`: R2 incremental cache, DO queue, D1 tag cache; placeholders to fill, see STATUS.md) |
| `pnpm typecheck`, `pnpm test` | types; unit and component tests with 100% coverage |
| `pnpm test:integration` | real-backend API tests in `integration/` (needs `BACKEND_URL`, else skipped) |
| `pnpm test:dev-smoke` | Playwright smoke in `e2e-dev/` against the dev backend (`.env.dev`, `build:dev`, port 3101) |
| `pnpm test:perf` | Lighthouse budgets on the mock production build (`build:mock` first, port 3105) |
| `pnpm e2e` / `e2e:update` | Playwright (ports 3100 ok, 3101 empty, 3102 error); run `build:mock` first and stop old `next-server` processes |

## Conventions
- Send `Accept-Language` and `credentials: 'include'` so the refresh cookie travels (see [../docs/api/customer/auth.md](../docs/api/customer/auth.md)).
- Show `error.message` from the response; switch on `error.code` ([../docs/api/errors.md](../docs/api/errors.md)).
- Money arrives in fils; render it as JOD with 3 decimals.
- Render page Markdown with a safe renderer (no raw HTML); use only banner links the API returns.
- Order confirmation needs an `Idempotency-Key` header ([../docs/api/customer/orders.md](../docs/api/customer/orders.md)).

## Read for a task
Always [../docs/api/common.md](../docs/api/common.md), then only the files for the screen:
- [../docs/api/customer/auth.md](../docs/api/customer/auth.md): OTP login and the refresh cookie
- [../docs/api/customer/catalog-search.md](../docs/api/customer/catalog-search.md), [../docs/api/customer/cart-wishlist.md](../docs/api/customer/cart-wishlist.md), [../docs/api/customer/orders.md](../docs/api/customer/orders.md), [../docs/api/customer/addresses-locations.md](../docs/api/customer/addresses-locations.md), [../docs/api/customer/content.md](../docs/api/customer/content.md): by screen

Business behaviour: [../docs/business.md](../docs/business.md) (section 2). System design: [../docs/architecture.md](../docs/architecture.md).

## Messages and mocks (owned by this app)
- Texts: `src/i18n/{en,ar}.ts` extend the shared `common` messages from `@niche/core`; import `translate` and `MessageKey` from `@/i18n`. The parity test fails if ar and en keys differ.
- Mocks: `src/mocks/` (fixtures, routes, entry) built on the shared engine `@niche/api-client/mocks` (`route`, `ok`, `page`, `failure`, `createMockFetch`). Only `src/infrastructure/mock-loader.ts` may import `@/mocks`, behind `NEXT_PUBLIC_APP_ENV === 'mock'`. Mocks follow the API contract, are stateful where the flow needs it, and cover the `ok`, `empty`, `error` and `slow` scenarios.
