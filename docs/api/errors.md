# Error codes

Every error has a stable `code`, an HTTP status and a message in Arabic or English (by `Accept-Language`). Shapes are in [common.md](common.md).

# 4. Error codes

| Code | HTTP | Meaning / what to do |
| --- | --- | --- |
| `INTERNAL_ERROR` | 500 | Unexpected server problem. Show a generic message; retry later. |
| `BAD_REQUEST` | 400 | Request is malformed in a way not covered by another code. |
| `VALIDATION_FAILED` | 422 | One or more fields are invalid; see `details`. Unknown fields are rejected too (`rule: whitelistValidation`). |
| `INVALID_JSON` | 400 | The body is not valid JSON. |
| `UNAUTHENTICATED` | 401 | Missing, invalid or expired credentials. Refresh the token or sign in. |
| `FORBIDDEN` | 403 | Signed in but not allowed (for example, another customer's resource or a blocked account). |
| `ROUTE_NOT_FOUND` | 404 | The path or method does not exist. |
| `RESOURCE_NOT_FOUND` | 404 | The id does not exist or is not visible to you. |
| `METHOD_NOT_ALLOWED` | 405 | HTTP method not allowed on this path. |
| `CONFLICT` | 409 | The request conflicts with the current state. |
| `PAYLOAD_TOO_LARGE` | 413 | Body exceeds the size limit. |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | Unsupported `Content-Type` or encoding. |
| `RATE_LIMITED` | 429 | Too many requests; wait `Retry-After` seconds. |
| `SERVICE_UNAVAILABLE` | 503 | A dependency is temporarily down; retry shortly. Also returned by OTP, login, refresh and order creation when the rate limiter (Redis) is down: they fail closed. |
| `OTP_RESEND_TOO_SOON` | 429 | A new code was requested before the resend delay. `Retry-After` and the message give the seconds left. |
| `OTP_HOURLY_LIMIT_REACHED` | 429 | Too many codes requested for this phone or IP in the last hour. |
| `OTP_BLOCKED` | 429 | Too many wrong codes; the phone is blocked for 15 minutes (`Retry-After`). |
| `OTP_INVALID` | 400 | Wrong code. The message states the attempts left. |
| `OTP_EXPIRED` | 400 | The code expired, was already used, or was never requested. Request a new one. |
| `OTP_DELIVERY_FAILED` | 503 | The code could not be sent. Retry shortly; the cooldown is not consumed. |
| `INVALID_CREDENTIALS` | 401 | Wrong admin email or password. |
| `TOO_MANY_LOGIN_ATTEMPTS` | 429 | Admin login is temporarily locked (`Retry-After`). |
| `INVALID_REFRESH_TOKEN` | 401 | The refresh cookie is missing, expired, revoked or reused. Sign in again. |
| `REGISTRATION_TOKEN_INVALID` | 400 | The registration token expired or is invalid. Verify the phone again. |
| `PHONE_ALREADY_REGISTERED` | 409 | An account already exists for this phone. |
| `ACCOUNT_BLOCKED` | 403 | The customer account is blocked. |
| `ADDRESS_LIMIT_REACHED` | 422 | The customer has the maximum number of saved addresses. |
| `LOCATION_INVALID` | 422 | `cityId`/`areaId` do not exist, are inactive, or the area is not in the city. |
| `SLUG_ALREADY_EXISTS` | 409 | The explicit `slug` is used by another item. |
| `RESOURCE_IN_USE` | 409 | Deleting something still referenced (city with areas, area with addresses, category with products, media attached to a product, non-draft product). |
| `SEARCH_UNAVAILABLE` | 503 | Typesense could not be reached. Only search endpoints fail; browsing the catalog keeps working. |
| `STORAGE_UNAVAILABLE` | 503 | R2 (file storage) could not be reached. The catalog itself keeps working. |
| `PRODUCT_INCOMPLETE` | 422 | Publishing needs a supplier, at least one variant and one image; `details` lists what is missing. |
| `CATALOG_REFERENCE_INVALID` | 422 | A referenced category, supplier, media or variant image does not exist or is of the wrong kind. |
| `PRODUCT_UNAVAILABLE` | 409 | The product is not published or is out of stock, so it cannot be added to the cart. |
| `INSUFFICIENT_STOCK` | 409 | The requested quantity is more than what is in stock; the message says how many are left. |
| `IDEMPOTENCY_KEY_REUSED` | 422 | Same key, different body. |
| `CART_EMPTY` | 422 | Checkout with nothing to order. |
| `ORDER_MIN_VALUE_NOT_MET` | 422 | Subtotal is below the `order.minOrderValue` setting (fils). |
| `ORDER_TOTAL_CHANGED` | 409 | `expectedTotal` differs from the server total; reload the cart and ask the customer again. |
| `ORDER_INVALID_TRANSITION` | 409 | Transition not in the state machine ([order-state-machine.md](order-state-machine.md)). |
| `ORDER_STATE_CHANGED` | 409 | A concurrent change won the race; reload the order. |
| `ORDER_CANNOT_CANCEL` | 409 | Customer cancel after `preparationStarted` or after the allowed statuses. |
| `ORDER_REQUIREMENT_MISSING` | 422 | e.g. delivery company, delivery person name/phone; `details` lists the fields. |
| `REFUND_EXCEEDS_PAID` | 422 | Admin refund above the paid total. |
| `FINANCE_NOT_SETTLEABLE` | 422 | Supplier payment or delivery settlement requested for an order or shipment that was not delivered. |
| `FINANCE_ALREADY_SETTLED` | 409 | The supplier payment or delivery settlement is already recorded. |
| `CORRECTION_NOT_SAFE` | 409 | Correct-last-status refused (stock no longer enough, last entry is a correction, or status is CANCELLED/REJECTED). |
| `IDEMPOTENCY_KEY_REQUIRED` | 422 | Order confirmation without the `Idempotency-Key` header. |
| `CART_QUANTITY_LIMIT` | 422 | The quantity of one item exceeds `cart.maxItemQuantity` (admin setting). |

Each endpoint section below lists the extra codes it can return. New codes are appended to this table in the phase that introduces them.
