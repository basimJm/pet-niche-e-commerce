# Customer: reviews, notifications, banners, pages



## 9.11 Reviews, notifications, banners, pages

Product views and cards now include `rating: { average, count }` (visible reviews only; `0` / `0` when there are none).

**Reviews.** One review per customer and product, rating `1`-`5`, optional `comment` (max `REVIEW_COMMENT_MAX_LENGTH`, default 2000). Any signed-in customer may review a published product. The customer can edit the review but cannot delete it (no DELETE route). A review the store hid is not listed, not counted in the average, and stays hidden when edited; the author still sees it with `hidden: true` (the reason is never returned). Authors are shown as `First L.`; no customer id is returned.

| Method | Path | Auth | Request | Notes |
| --- | --- | --- | --- | --- |
| GET | `/customer/products/:idOrSlug/reviews` | none | `page`, `limit`, `sort` (`createdAt`, `rating`; default `-createdAt`), `rating` (1-5) | Items `{ id, authorName, rating, comment, verifiedBuyer, createdAt, editedAt }`. `meta.summary = { average, count, distribution: { "1": n, ... "5": n } }`. `verifiedBuyer` is true when the author has a delivered order with the product. |
| PUT | `/customer/products/:idOrSlug/reviews/me` | customer | `{ rating, comment? }` | `200` `{ id, productId, rating, comment, hidden, createdAt, editedAt }`; `meta.created` is true for the first submission; `meta.summary` is the new summary. The product's search document is updated in the background. |
| GET | `/customer/products/:idOrSlug/reviews/me` | customer | | My review, or `404 RESOURCE_NOT_FOUND`. |
| GET | `/customer/reviews` | customer | `page`, `limit` | All my reviews, newest first. Each item is `{ id, productId, productName: { ar, en } \| null, productSlug \| null, rating, comment, hidden, createdAt, editedAt }` (`null` when the product no longer exists). |

Errors: `401 UNAUTHENTICATED`, `422 VALIDATION_FAILED` (rating not an integer 1-5, comment too long, unknown field), `404 RESOURCE_NOT_FOUND` (unknown or unpublished product).

**Notifications.** Created by the server: order status changes (`order.status`), a request to rate after delivery (`order.rate`, withdrawn if the delivery is corrected) and admin offers (`offer`). Titles and bodies are `{ ar, en }`; `data` is a small string map (e.g. `orderNumber`, `productId`).

| Method | Path | Request | Notes |
| --- | --- | --- | --- |
| GET | `/customer/notifications` | `page`, `limit`, `unread` (boolean) | Own notifications, newest first: `{ id, type, title, body, data, read, createdAt }`. `meta.unread` is the unread count. |
| GET | `/customer/notifications/unread-count` | | `{ unread }`. |
| POST | `/customer/notifications/:id/read` | | `200` `{ id, read: true }`; `404` for another customer's notification. |
| POST | `/customer/notifications/read-all` | | `200` `{ updated }`. |

All four need the customer token (`401 UNAUTHENTICATED`).

**Banners and pages** (public, no token).

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/customer/banners` | Active banners by `sortOrder`: `{ id, title, subtitle, image, ctaLabel, ctaLink }`. `ctaLink` is an app path (`/...`) or an https link entered by the admin; `ctaLabel` and `ctaLink` are both null when there is no button. |
| GET | `/customer/pages` | Published pages: `{ slug, title }`. |
| GET | `/customer/pages/:slug` | `{ slug, title, content, updatedAt }`. `content` is Markdown per language; sanitize it before rendering. Slugs: `contact`, `about`, `faq`, `shipping-policy`, `return-policy`, `privacy`, `terms`. `404 RESOURCE_NOT_FOUND` when unknown or unpublished. |
