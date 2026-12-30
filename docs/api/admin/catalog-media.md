# Admin: locations, media, categories, products



## 10.3 Locations

| Method | Path | Notes |
| --- | --- | --- |
| GET / POST | `/admin/locations/cities` | List (filters `isActive`, `search`; sort `sortOrder`, `createdAt`, `name`) / create `{ "name": {ar,en}, "sortOrder", "isActive" }`. |
| GET / PATCH / DELETE | `/admin/locations/cities/:id` | Delete returns `409 RESOURCE_IN_USE` while the city has areas. |
| GET / POST | `/admin/locations/areas` | List (filters `cityId`, `isActive`, `search`; sort `createdAt`, `name`, `deliveryFee`) / create `{ "cityId", "name": {ar,en}, "deliveryFee": 2000, "isActive" }`. |
| GET / PATCH / DELETE | `/admin/locations/areas/:id` | Delete returns `409 RESOURCE_IN_USE` when addresses use the area; deactivate it instead. |

Errors: `404 RESOURCE_NOT_FOUND`, `409 RESOURCE_IN_USE`, `422 VALIDATION_FAILED`.

## 10.4 Media and the upload flow

Images and videos are uploaded first, then referenced by ID from products and categories.

1. `POST /admin/media` as `multipart/form-data`, field `file` -> `201` with the media object. The type is detected from the file content (JPEG, PNG, WebP images; MP4, WebM video); the file name and `Content-Type` are ignored. Images are re-encoded to WebP in several sizes. Limits come from `MEDIA_MAX_IMAGE_BYTES` and `MEDIA_MAX_VIDEO_BYTES`.
2. Send the returned `id` in `mediaIds` / `videoId` of a product, or `imageId` of a category. Attached media is owned by that record.
3. Replace a file with `PUT /admin/media/:id/file` (same field, same kind). The ID stays the same, the URLs change (new object key), the old objects are deleted and purged from the CDN. Always use the URLs from the latest response.
4. Media that is never attached, or was detached, is deleted automatically after `MEDIA_ORPHAN_TTL_HOURS`.

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/admin/media` | Upload -> `201`. |
| GET | `/admin/media` | Paginated. Filters `kind`, `attached` (`true`/`false`). |
| GET | `/admin/media/:id` | One media object. |
| PUT | `/admin/media/:id/file` | Replace the file -> `200`. |
| DELETE | `/admin/media/:id` | Removes the record, the stored objects and the cached copies. `409 RESOURCE_IN_USE` while attached; detach first. |

Errors: `413 PAYLOAD_TOO_LARGE`, `415 UNSUPPORTED_MEDIA_TYPE`, `409 RESOURCE_IN_USE`, `404 RESOURCE_NOT_FOUND`, `503 STORAGE_UNAVAILABLE`.

## 10.5 Categories

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/admin/categories` | Paginated. Filters `isActive`, `search`. |
| POST | `/admin/categories` | `{ "name": {ar,en}, "description": {ar,en}, "slug"?, "imageId"?, "sortOrder"?, "isActive"? }` -> `201`. The slug is generated from the English name when omitted. |
| GET / PATCH / DELETE | `/admin/categories/:id` | Delete returns `409 RESOURCE_IN_USE` while products use it. |

Errors: `404 RESOURCE_NOT_FOUND`, `409 SLUG_ALREADY_EXISTS`, `409 RESOURCE_IN_USE`, `422 CATALOG_REFERENCE_INVALID` (bad `imageId`), `422 VALIDATION_FAILED`.

## 10.6 Products

Admin product object (internal fields included):

```json
{ "id": "665f...", "slug": "leather-wallet", "name": { "ar": "محفظة جلد", "en": "Leather Wallet" },
  "categoryId": "665f...", "supplierId": "665f...", "status": "active",
  "price": 10000, "supplierCost": 6000, "salePrice": 8500, "discountActive": true,
  "discount": { "type": "percentage", "value": 15, "startsAt": null, "endsAt": "2026-06-30T20:59:59.000Z" },
  "isRecommended": false, "mediaIds": ["665f..."], "images": [], "video": null,
  "variants": [{ "id": "665f...", "sku": "W-1", "color": null, "size": "M", "quantity": 5, "available": 5, "reserved": 0, "imageIds": [] }] }
```

Statuses: `draft`, `active`, `out_of_stock`, `archived`. Price and supplier cost are per product, in fils. A percentage discount is 1-99 and is rounded half up to a whole fil; a fixed discount must be below the price; `endsAt` must follow `startsAt`; both dates are optional.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/admin/products` | Paginated. Filters `status`, `categoryId`, `supplierId`, `minPrice`, `maxPrice`, `availability`, `isRecommended`, `search`. |
| POST | `/admin/products` | Create -> `201`. Needs `name`, `description`, `categoryId`, `price`, `supplierCost`, `seo`, `variants[]`; optional `slug`, `supplierId`, `discount`, `isRecommended`, `mediaIds`, `videoId`, `status` (default `draft`). |
| GET / PATCH | `/admin/products/:id` | Partial update; `discount: null` removes the discount, `supplierId: null` clears the supplier. |
| PATCH | `/admin/products/:id/status` | `{ "status": "active" }`. Publishing (`active`/`out_of_stock`) needs a supplier, at least one variant, one image and a price, otherwise `422 PRODUCT_INCOMPLETE` with the missing fields in `details`. |
| DELETE | `/admin/products/:id` | Only drafts; otherwise archive it (`409 RESOURCE_IN_USE`). Releases its media. |
| POST | `/admin/products/:id/variants` | `{ "sku"?, "color"?, "size"?, "quantity", "imageIds"? }` -> `201` with the product. |
| PATCH / DELETE | `/admin/products/:id/variants/:variantId` | A product always keeps at least one variant. |
| GET | `/admin/stock-movements` | Stock ledger, newest first, paginated (`page`, `limit`). Filters `variantId`, `productId`, `orderId`, `type` (`reserve`, `release`, `consume`, `writeoff`, `restock`, `correction`, `admin_adjust`). Items: `id, type, productId, variantId, orderId, itemId, quantity, availableDelta, reservedDelta, availableBefore, availableAfter, reservedBefore, reservedAfter, actor { type: customer\|admin\|system, id }, reason, at`; absent ids and reason are `null`. |

`quantity` and `available` are the same number (units to sell now); `reserved` is the number held for open orders (read only). Send `available` (or `quantity`) in a variant `PATCH` to change stock; `reserved` is rejected. See [order-state-machine.md](../order-state-machine.md) section 11.9.

Variant `imageIds` must be part of the product `mediaIds`; removing a gallery image that a variant uses fails with `422 CATALOG_REFERENCE_INVALID`.

Errors: `404 RESOURCE_NOT_FOUND`, `409 SLUG_ALREADY_EXISTS`, `409 RESOURCE_IN_USE`, `422 PRODUCT_INCOMPLETE`, `422 CATALOG_REFERENCE_INVALID` (unknown category, supplier or media), `422 VALIDATION_FAILED`.
