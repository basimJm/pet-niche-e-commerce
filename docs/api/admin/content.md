# Admin: reviews, notifications, banners, pages



## 10.15 Reviews, notifications, banners, pages

All routes need the admin token (`401 UNAUTHENTICATED`; `422 VALIDATION_FAILED`; `404 RESOURCE_NOT_FOUND`).

| Method | Path | Request | Notes |
| --- | --- | --- | --- |
| GET | `/admin/reviews` | `page`, `limit`, `sort` (`createdAt`, `rating`), `productId`, `customerId`, `rating`, `hidden`, `search` | Reviews including hidden ones: `{ id, productId, productName: { ar, en } \| null, productSlug \| null, customerId, authorName, rating, comment, verifiedBuyer, hidden, hiddenReason, hiddenAt, createdAt, editedAt }`. |
| GET | `/admin/reviews/:id` | | One review (same shape; hide and unhide return it too). |
| POST | `/admin/reviews/:id/hide` | `{ reason? }` | `200`. Removes it from the product page, the average and the count, and queues a search sync. `reason` is internal. |
| POST | `/admin/reviews/:id/unhide` | | `200`. |
| POST | `/admin/notifications/broadcast` | `{ title: {ar, en}, body: {ar, en}, data?: {string: string} }` | `202` the broadcast `{ id, title, body, data, status, delivered, createdAt, completedAt }`. Sent to every active (not blocked) customer by a background job; one notification per customer, never duplicated on retry. A failing job emails the admin and can be retried with `POST /admin/outbox/retry`. |
| GET | `/admin/notifications/broadcasts` | `page`, `limit` | Newest first. |
| GET | `/admin/notifications/broadcasts/:id` | | `status`: `pending` -> `sending` -> `sent`; `delivered` is the recipient count. |
| GET | `/admin/banners` | `page`, `limit`, `sort` (`sortOrder`, `createdAt`), `isActive` | Includes `imageId`, `image`, `isActive`. |
| POST | `/admin/banners` | `{ title: {ar, en}, subtitle?: {ar, en}, imageId, ctaLabel?: {ar, en}, ctaLink?, sortOrder?, isActive? }` | `201`. `imageId` comes from `POST /admin/media`. `ctaLabel` and `ctaLink` go together; `ctaLink` starts with `/` or `https://`. |
| GET | `/admin/banners/:id` | | |
| PATCH | `/admin/banners/:id` | any body field | A new `imageId` replaces the old image (the old one is released and cleaned up). Send `ctaLabel: null` and `ctaLink: null` together to remove the button. |
| DELETE | `/admin/banners/:id` | | `200` `{ id, deleted: true }`; releases the image. |
| GET | `/admin/pages` | | All seven pages in a fixed order; `exists: false` for pages not written yet. |
| GET | `/admin/pages/:slug` | | One page. An unknown `slug` (not one of the seven) is `404 RESOURCE_NOT_FOUND`. |
| PUT | `/admin/pages/:slug` | `{ title: {ar, en}, content: {ar, en}, isPublished }` | Creates or replaces. Publishing needs non-empty text in both languages. Pages cannot be deleted; unpublish instead. Content is Markdown: raw HTML tags and `javascript:`, `vbscript:`, `data:` links are rejected with `422 VALIDATION_FAILED`. |
