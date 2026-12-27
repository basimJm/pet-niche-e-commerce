# Customer: cart and wishlist



## 9.8 Cart

One cart per signed-in customer, stored on the server. Every read re-reads price, availability and stock from the database (never from search), so the cart is always current. All endpoints need a customer bearer token and return the full cart:

```json
{ "success": true, "data": {
  "items": [{
    "variantId": "665f...", "product": { "id": "665e...", "slug": "leather-wallet", "name": { "ar": "...", "en": "Leather Wallet" }, "price": 10000, "salePrice": 8000, "image": { "...": "..." } },
    "variant": { "id": "665f...", "sku": null, "color": "Brown", "size": null, "image": null },
    "quantity": 2, "maxQuantity": 5, "unitPrice": 10000, "salePrice": 8000, "lineTotal": 16000, "issue": null
  }],
  "itemCount": 2, "subtotal": 16000, "minOrderValue": 0, "meetsMinimumOrder": true, "checkoutReady": true
} }
```

`issue` is `null`, `unavailable` (sold out) or `insufficient_stock` (quantity above what is left; lower it or remove the line). `maxQuantity` is the lower of stock and the `cart.maxItemQuantity` setting. Lines of products that are unpublished or deleted disappear. `itemCount` and `subtotal` count only lines without an issue. `checkoutReady` is true when the cart is not empty, no line has an issue and `subtotal >= minOrderValue` (`order.minOrderValue` setting; 0 disables it). Stock counts are never exposed.

| Method | Path | Request | Notes |
| --- | --- | --- | --- |
| GET | `/customer/cart` | - | `200` the cart. |
| POST | `/customer/cart/items` | `{ "productId", "variantId", "quantity" }` | `201`. Adds `quantity` to the line if it already exists. |
| PATCH | `/customer/cart/items/:variantId` | `{ "quantity" }` | `200`. Sets the line quantity. |
| DELETE | `/customer/cart/items/:variantId` | - | `200` the cart without that line; `404 RESOURCE_NOT_FOUND` if not in the cart. |
| DELETE | `/customer/cart` | - | `200` `{ "cleared": true }`. |

Errors: `401 UNAUTHENTICATED`, `422 VALIDATION_FAILED`, `404 RESOURCE_NOT_FOUND` (product not published or not found; line not in cart), `422 CATALOG_REFERENCE_INVALID` (variant does not belong to the product), `409 PRODUCT_UNAVAILABLE`, `409 INSUFFICIENT_STOCK`, `422 CART_QUANTITY_LIMIT`.

## 9.9 Wishlist

| Method | Path | Request | Notes |
| --- | --- | --- | --- |
| GET | `/customer/wishlist` | `page`, `limit` | Paginated product cards (same shape as 9.6 in [catalog-search.md](catalog-search.md)), most recently saved first. Products no longer published are hidden. |
| POST | `/customer/wishlist` | `{ "productId" }` | `200` `{ "saved": true }`. Saving a product twice is not an error. `404 RESOURCE_NOT_FOUND` if the product is not published. |
| DELETE | `/customer/wishlist/:productId` | - | `200` `{ "removed": true }`; `404 RESOURCE_NOT_FOUND` if it was not saved. |

Errors: `401 UNAUTHENTICATED`, `422 VALIDATION_FAILED`.
