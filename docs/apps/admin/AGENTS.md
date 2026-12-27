# Admin panel (branch `admin`)

Not created yet: there is no code and no folder for it. When it is created, move this file next to the app code and keep a link here.

## Stack
Next.js (TypeScript), Arabic and English with RTL. The exact setup is decided when the app is started; record it here and in [STATUS.md](STATUS.md) then.

## Structure and commands
To be defined at creation. Rules already fixed: it talks only to `/api/v1/admin/*` (plus health), reads no database, and takes every contract from [../../api/index.md](../../api/index.md).

## Conventions
- Send `Accept-Language` and, for cookie auth, `credentials: 'include'` (see [../../api/admin/auth-customers.md](../../api/admin/auth-customers.md)).
- Show `error.message` from the response; switch on `error.code` ([../../api/errors.md](../../api/errors.md)).
- Money arrives in fils; render it as JOD with 3 decimals.
- Render page Markdown with a safe renderer (no raw HTML).

## Read for a task
Always [../../api/common.md](../../api/common.md), then only the files for the screen:
- [../../api/admin/auth-customers.md](../../api/admin/auth-customers.md): login, customers
- [../../api/admin/orders.md](../../api/admin/orders.md) and [../../api/order-state-machine.md](../../api/order-state-machine.md): order actions
- [../../api/admin/catalog-media.md](../../api/admin/catalog-media.md), [../../api/admin/partners-finance.md](../../api/admin/partners-finance.md), [../../api/admin/search-settings.md](../../api/admin/search-settings.md), [../../api/admin/content.md](../../api/admin/content.md): by screen

Business behaviour: [../../business.md](../../business.md) (section 7). System design: [../../architecture.md](../../architecture.md).
