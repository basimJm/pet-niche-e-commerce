# Admin panel (`niche-admin/`, branch `admin`)

Built on branch `admin` in this folder; shared packages change only in their own PR.

## Stack
Next.js 16 (App Router, TypeScript strict), React 19, pnpm workspace. Shared code is consumed as source from `../packages/` (`@niche/core`, `@niche/ui`, `@niche/api-client`); see [../packages/STATUS.md](../packages/STATUS.md). Vitest (100% coverage) and Playwright.

## Structure and commands
`src/domain` (types, pure rules), `src/application` (use cases and ports), `src/infrastructure` (config, brand, API gateways, mock loader), `src/presentation` (components, view models), `src/app` (routes only). UI never calls `fetch`; it goes through a gateway. The shell (sidebar from `src/domain/navigation.ts`) wraps each screen; login has no shell. Always `noindex` (header, meta, robots).
Environments: `.env.mock.example` (used directly), `.env.dev.example`, `.env.prod.example` (copy to `.env.dev` / `.env.prod`). Mock data lives only in the mock build; `pnpm test:mock-exclusion` at the root fails otherwise.

| Command | Does |
| --- | --- |
| `pnpm dev:mock` / `pnpm dev` | local server on port 3200 (mock / real dev backend) |
| `pnpm build:mock` / `build:dev` / `build` | production build per environment |
| `pnpm build:node` + `pnpm start:node` | standalone Node server build |
| `pnpm cf:build` / `cf:preview` | OpenNext Cloudflare build and local preview (config in `deploy/cloudflare/`) |
| `pnpm typecheck`, `pnpm test` | types; unit and component tests with 100% coverage |
| `pnpm e2e` / `e2e:update` | Playwright (port 3201); run `build:mock` first and stop old `next-server` processes |

## Conventions
- Send `Accept-Language` and, for cookie auth, `credentials: 'include'` (see [../docs/api/admin/auth-customers.md](../docs/api/admin/auth-customers.md)).
- Show `error.message` from the response; switch on `error.code` ([../docs/api/errors.md](../docs/api/errors.md)).
- Money arrives in fils; render it as JOD with 3 decimals.
- Render page Markdown with a safe renderer (no raw HTML).

## Read for a task
Always [../docs/api/common.md](../docs/api/common.md), then only the files for the screen:
- [../docs/api/admin/auth-customers.md](../docs/api/admin/auth-customers.md): login, customers
- [../docs/api/admin/orders.md](../docs/api/admin/orders.md) and [../docs/api/order-state-machine.md](../docs/api/order-state-machine.md): order actions
- [../docs/api/admin/catalog-media.md](../docs/api/admin/catalog-media.md), [../docs/api/admin/partners-finance.md](../docs/api/admin/partners-finance.md), [../docs/api/admin/search-settings.md](../docs/api/admin/search-settings.md), [../docs/api/admin/content.md](../docs/api/admin/content.md): by screen

Business behaviour: [../docs/business.md](../docs/business.md) (section 7). System design: [../docs/architecture.md](../docs/architecture.md).

## Messages and mocks (owned by this app)
- Texts: `src/i18n/{en,ar}.ts` extend the shared `common` messages from `@niche/core`; import `translate` and `MessageKey` from `@/i18n`. The parity test fails if ar and en keys differ.
- Mocks: `src/mocks/` (fixtures, routes, entry) built on the shared engine `@niche/api-client/mocks` (`route`, `ok`, `page`, `failure`, `createMockFetch`). Only `src/infrastructure/mock-loader.ts` may import `@/mocks`, behind `NEXT_PUBLIC_APP_ENV === 'mock'`. Mocks follow the API contract, are stateful where the flow needs it, and cover the `ok`, `empty`, `error` and `slow` scenarios.

## Structure and tests (phase 2)
- `src/presentation/kit/`: reusable DataList/table, forms (`FormDialog`, `InlineForm`, markdown field), confirm dialogs, toasts, state components, `useOptions`. Screens in `src/presentation/screens/`, routes in `src/app/[locale]/(admin)/**` (thin glue, excluded from coverage).
- Unit tests: `pnpm test` (100% threshold). Use `renderApp(ui, {locale, scenario, gateway})`.
- E2E: `pnpm build:mock` first, then `pnpm e2e` (port 3201); `pnpm e2e:update` regenerates macOS snapshots; CI uses `--ignore-snapshots`. Specs: `e2e/screens.spec.ts` (every screen, ar/en, light/dark, mobile/desktop, axe) and `e2e/flows.spec.ts`.
- Decisions and shared requests are listed in STATUS.md.
