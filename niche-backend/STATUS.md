# Backend status

## Done
All nine delivery phases: foundation, auth and customers, locations/catalog/media, search with outbox sync, cart and wishlist, orders (v2 state machine, outbox, queues), suppliers/delivery companies/finance/dashboard, reviews/notifications/banners/pages, seed and docs/security review. Lint, typecheck, build, unit and e2e tests passed at the end of phase 9. Docs: Swagger (customer and admin), Postman, [../docs/api/index.md](../docs/api/index.md), README with production checklist. AI context system (AGENTS.md, docs/architecture.md, docs/api split). Repository restructured: git root is the parent folder; shared docs live in `../docs`.

## Pending
- Git: repository initialised at the parent folder, nothing committed yet. Waiting for the owner's approval to commit and push (push with the `basimJm` account), then: branches `server`, `admin`, `customer`, pre-push hook and ruleset on `main`.
- Not tested against real services: ARQAM (fields confirmed from their docs, no real OTP sent), R2 and Cloudflare cache purge, SMTP.
- Not done: load tests, backup restore rehearsal, multi-instance run, README on Windows/WSL and Ubuntu.
- Page Markdown is stored as text and not sanitized by the server; the frontends must render it safely.
- Example responses in `docs/api` were checked for routes and error codes, not field by field.

## Next
Finish the first push, then start the customer and admin apps from [../docs/api/index.md](../docs/api/index.md).
