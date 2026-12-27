# Customer website (branch `customer`)

Not created yet: there is no code and no folder for it. When it is created, move this file next to the app code and keep a link here.

## Stack
Next.js (TypeScript), Arabic and English with RTL. The exact setup is decided when the app is started; record it here and in [STATUS.md](STATUS.md) then.

## Structure and commands
To be defined at creation. Rules already fixed: it talks only to `/api/v1/customer/*` (plus health), reads no database, and takes every contract from [../../api/index.md](../../api/index.md).

## Conventions
- Send `Accept-Language` and `credentials: 'include'` so the refresh cookie travels (see [../../api/customer/auth.md](../../api/customer/auth.md)).
- Show `error.message` from the response; switch on `error.code` ([../../api/errors.md](../../api/errors.md)).
- Money arrives in fils; render it as JOD with 3 decimals.
- Render page Markdown with a safe renderer (no raw HTML); use only banner links the API returns.
- Order confirmation needs an `Idempotency-Key` header ([../../api/customer/orders.md](../../api/customer/orders.md)).

## Read for a task
Always [../../api/common.md](../../api/common.md), then only the files for the screen:
- [../../api/customer/auth.md](../../api/customer/auth.md): OTP login and the refresh cookie
- [../../api/customer/catalog-search.md](../../api/customer/catalog-search.md), [../../api/customer/cart-wishlist.md](../../api/customer/cart-wishlist.md), [../../api/customer/orders.md](../../api/customer/orders.md), [../../api/customer/addresses-locations.md](../../api/customer/addresses-locations.md), [../../api/customer/content.md](../../api/customer/content.md): by screen

Business behaviour: [../../business.md](../../business.md) (section 2). System design: [../../architecture.md](../../architecture.md).
