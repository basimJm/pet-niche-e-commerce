# Backend status

## Done
All nine delivery phases: foundation, auth and customers, locations/catalog/media, search with outbox sync, cart and wishlist, orders (v2 state machine, outbox, queues), suppliers/delivery companies/finance/dashboard, reviews/notifications/banners/pages, seed and docs/security review. Lint, typecheck, build, unit and e2e tests passed at the end of phase 9. Docs: Swagger (customer and admin), Postman, [../docs/api/index.md](../docs/api/index.md), README with production checklist. Response schemas (G3): every customer and admin operation declares a strict zod schema with `@ApiData` (`src/shared/swagger/api-data.ts`, shared pieces in `common-schemas.ts`); in test runs `ResponseContractInterceptor` fails any response that differs, `npm run test:contract` fails if an operation was never exercised, and `docs.spec.ts` fails if an operation lacks a schema. Best sellers (`GET /customer/products/best-sellers`, setting `catalog.bestSellersWindowDays`) and recommended (`GET /customer/products/recommended`). OpenAPI path parameters: every `{param}` is declared with a schema (param DTOs use `@ApiProperty`; `docs.spec.ts` fails otherwise). AI context system (AGENTS.md, docs/architecture.md, docs/api split). Repository restructured: git root is the parent folder; shared docs live in `../docs`.

## Pending
- Git: done. `main`, `server`, `admin`, `customer` are on `origin` (basimJm/pet-niche-e-commerce); the pre-push hook (`core.hooksPath=.githooks`, set per clone) and the `protect-main` ruleset (PR required, no force push, no deletion, no bypass) are active. The repo is still public; the owner will make it private. Work only on branches and open pull requests.
- Not tested against real services: ARQAM (fields confirmed from their docs, no real OTP sent), R2 and Cloudflare cache purge, SMTP.
- Not done: load tests, backup restore rehearsal, multi-instance run, README on Windows/WSL and Ubuntu.
- Page Markdown is stored as text and not sanitized by the server; the frontends must render it safely.
- Example responses in `docs/api` were checked for routes and error codes, not field by field.

## Next
Owner asks: commit, push `server`, open a PR. Then start the customer and admin apps from [../docs/api/index.md](../docs/api/index.md).
