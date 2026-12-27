# API guide index

Everything a frontend needs without reading backend code. Read [common.md](common.md) first, then only the file for your task. Base URLs: `/api/v1/customer/*`, `/api/v1/admin/*`. Fields and error codes are only added, never renamed or removed.

| File | Covers |
| --- | --- |
| [common.md](common.md) | Base URLs, headers, language, response envelope, pagination and filters, rate limits, money and dates, health endpoints |
| [errors.md](errors.md) | Every error code with HTTP status and meaning |
| [order-state-machine.md](order-state-machine.md) | Order states, allowed transitions per actor, supplier fulfillment, refunds, corrections |

## Customer
| File | Covers |
| --- | --- |
| [customer/auth.md](customer/auth.md) | OTP login, registration, refresh cookie flow, logout, profile |
| [customer/addresses-locations.md](customer/addresses-locations.md) | Addresses, cities and areas with fees |
| [customer/catalog-search.md](customer/catalog-search.md) | Categories, products, new arrivals, related, search, suggestions, popular and recent searches |
| [customer/cart-wishlist.md](customer/cart-wishlist.md) | Cart and wishlist |
| [customer/orders.md](customer/orders.md) | Checkout (idempotency), my orders, tracking, cancel |
| [customer/content.md](customer/content.md) | Reviews, notifications, banners, pages |

## Admin
| File | Covers |
| --- | --- |
| [admin/auth-customers.md](admin/auth-customers.md) | Admin login and session, customer management |
| [admin/catalog-media.md](admin/catalog-media.md) | Cities and areas, media upload flow, categories, products and variants |
| [admin/orders.md](admin/orders.md) | All order actions |
| [admin/partners-finance.md](admin/partners-finance.md) | Suppliers, delivery companies, finance, dashboard |
| [admin/search-settings.md](admin/search-settings.md) | Search index tools, settings, failed background events |
| [admin/content.md](admin/content.md) | Reviews moderation, broadcasts, banners, pages |

Machine-readable contracts: `niche-backend/docs/openapi/{customer,admin}.json` and Postman collections in `niche-backend/docs/postman/` (regenerate with `npm run docs:generate` inside `niche-backend/`).
