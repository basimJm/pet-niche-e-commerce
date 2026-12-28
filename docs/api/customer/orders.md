# Customer: orders

Order states and the allowed actions are in [../order-state-machine.md](../order-state-machine.md).

## 9.10 Orders

All endpoints need a customer bearer token. A customer sees only their own orders (others are `404 RESOURCE_NOT_FOUND`). Supplier data, supplier cost, internal notes, per-supplier fulfillment and who/why of timeline entries are never returned.

Customer-facing `status` values: `RECEIVED`, `CONFIRMED`, `PREPARING`, `ON_THE_WAY`, `DELIVERED`, or a side state as it is: `CANCELLED`, `REJECTED`, `DELIVERY_FAILED`, `RETURNED`, `REFUNDED`. It never moves backwards.

### `POST /customer/orders`

Confirms an order. Rate limited (`ORDER`). Header **`Idempotency-Key`** is required (unique string, max 100 chars, new per order attempt). Repeating the same key with the same body returns the original order; the same key with another body is `422 IDEMPOTENCY_KEY_REUSED`.

Request: `{ "addressId": "665a...", "buyNow": { "productId", "variantId", "quantity" }?, "expectedTotal": 20200? }`. Without `buyNow` the cart is ordered and then cleared; with `buyNow` only that item is ordered and the cart is untouched. `expectedTotal` (fils) protects against price changes. In one transaction the server re-checks price, availability, delivery fee (from the address area), minimum order value and maximum quantity, decrements stock conditionally, creates the order and clears the cart.

Response `201`:
```json
{ "success": true, "data": {
  "id": "666a...", "orderNumber": "ORD-000123", "status": "RECEIVED", "createdAt": "2025-01-01T10:00:00.000Z",
  "itemCount": 2, "total": 20200, "canCancel": true,
  "items": [{ "id": "...", "productId": "...", "variantId": "...", "name": { "ar": "...", "en": "..." }, "variant": {}, "image": null, "quantity": 2, "unitPrice": 10000, "salePrice": 10000, "lineTotal": 20000 }],
  "address": { "recipientName": "...", "phone": "+962...", "cityName": { "ar": "", "en": "" }, "areaName": { "ar": "", "en": "" }, "street": "...", "building": null, "apartment": null, "deliveryNotes": null },
  "subtotal": 20000, "discountAmount": 0, "deliveryFee": 200, "refundedAmount": 0,
  "trackingNumber": null, "deliveryPerson": null,
  "timeline": [{ "status": "RECEIVED", "at": "2025-01-01T10:00:00.000Z" }]
} }
```
`trackingNumber` is the optional carrier number entered by the admin. `deliveryPerson` (`{name, phone}`) appears only while the status is `ON_THE_WAY` because of `ON_DELIVERY`.

Errors: `401 UNAUTHENTICATED`, `422 VALIDATION_FAILED`, `422 IDEMPOTENCY_KEY_REQUIRED`, `422 IDEMPOTENCY_KEY_REUSED`, `422 CART_EMPTY`, `422 ORDER_MIN_VALUE_NOT_MET`, `409 ORDER_TOTAL_CHANGED`, `409 PRODUCT_UNAVAILABLE`, `409 INSUFFICIENT_STOCK`, `422 CART_QUANTITY_LIMIT`, `404 RESOURCE_NOT_FOUND` (address), `429 RATE_LIMITED`.

| Method | Path | Request | Notes |
| --- | --- | --- | --- |
| GET | `/customer/orders` | `page`, `limit`, `sort` (`createdAt`, `total`), `group` (`active` \| `closed`) | Paginated summaries (`id, orderNumber, status, createdAt, itemCount, total, canCancel`), newest first. |
| GET | `/customer/orders/:idOrNumber` | - | `200` the detail shape above. Accepts the order id or the order number. |
| POST | `/customer/orders/:idOrNumber/cancel` | - | `201` the order. `409 ORDER_CANNOT_CANCEL` when the status does not allow it or any supplier started preparing, or the order changed at the same moment. Stock is restored once. |

Errors for the three: `401 UNAUTHENTICATED`, `404 RESOURCE_NOT_FOUND`, plus `409 ORDER_CANNOT_CANCEL` for cancel.
