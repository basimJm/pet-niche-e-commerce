# Admin: orders

Order states and the allowed actions are in [../order-state-machine.md](../order-state-machine.md).

## 10.9 Orders

All endpoints need an admin bearer token. Order ids may be replaced by the order number in the path. Every action returns the full admin order (items with supplier, cost and `stockReserved` (true while the item is held in the variant's reserved count, see 11.9), `suppliers[]` fulfillment, `deliveryAttempts[]`, `refunds[]`, `deliveryCostTotal`, `returnKind`, `notes`, full `timeline` with actor, reason and the customer status shown). Order states and allowed moves: section 11.

| Method | Path | Request | Notes |
| --- | --- | --- | --- |
| GET | `/admin/orders` | `page`, `limit`, `sort` (`createdAt`, `total`, `orderNumber`, `status`), `status` (repeatable), `search` (order number prefix), `customerId`, `supplierId`, `returnKind` (`AFTER_DELIVERY` \| `DELIVERY_FAILED`), `from`, `to` | Paginated summaries. Each has `customerName` (first and last name) and `customerPhone`, both `null` if the customer no longer exists, and `deliveryAreaName` and `deliveryCityName` (`{ ar, en }`, from the address snapshot taken at checkout; `null` only for an order without one). The detail and every action response carry all of them too. |
| GET | `/admin/orders/:id` | - | Full detail. |
| POST | `/admin/orders/:id/transition` | `{ "to", "reason"?, "restock"?, "restockItems"?, "companyId"?, "cost"?, "trackingNumber"?, "personName"?, "personPhone"? }` | `201`. `DELIVERY_ASSIGNED` needs `companyId` (an existing delivery company); `ON_DELIVERY` needs person name and phone; `cost` is the delivery cost of the attempt in fils. `restock`/`restockItems` apply to cancel, reject and return ([11.8](../order-state-machine.md)). Moves to `SUPPLIER_ACCEPTED`, `PREPARING`, `READY_FOR_PICKUP` happen through supplier updates, not here. |
| PATCH | `/admin/orders/:id/suppliers/:supplierId` | `{ "status": "ACCEPTED" \| "PREPARING" \| "READY" \| "DECLINED" }` | `200`. One step forward or `DECLINED`. The order advances when all suppliers reach the step. |
| POST | `/admin/orders/:id/switch-supplier` | `{ "items": [{ "itemId", "productId", "variantId", "supplierCost"?, "restoreOldStock"? }], "reason"? }` | `201`. See [11.3](../order-state-machine.md). The replacement must be an active product with stock. |
| POST | `/admin/orders/:id/refunds` | `{ "amount", "supplierRefund"?, "supplierId"?, "note"? }` | `201`. `422 REFUND_EXCEEDS_PAID` when total refunds would exceed the amount paid. |
| PATCH | `/admin/orders/:id/shipment` | `{ "cost"?, "trackingNumber"?, "personName"?, "personPhone"? }` | `200`. Updates the current delivery attempt. |
| POST | `/admin/orders/:id/correct-status` | `{ "reason", "notify"? }` | `201`. See [11.5](../order-state-machine.md). `409 CORRECTION_NOT_SAFE` when not allowed or stock cannot be reversed. |
| PATCH | `/admin/orders/:id/notes` | `{ "notes" }` | `200`. Internal notes. |

Errors: `401 UNAUTHENTICATED`, `422 VALIDATION_FAILED`, `404 RESOURCE_NOT_FOUND`, `409 ORDER_INVALID_TRANSITION`, `409 ORDER_STATE_CHANGED` (the order changed during the request; reload and retry), `422 ORDER_REQUIREMENT_MISSING` (details list the missing fields), `422 REFUND_EXCEEDS_PAID`, `409 CORRECTION_NOT_SAFE`, `409 INSUFFICIENT_STOCK`, `422 CATALOG_REFERENCE_INVALID`.

After commit, BullMQ jobs (retried with exponential backoff, failed jobs kept) email the admin about new orders, create customer notifications and update daily counters; a correction retracts the notification of the undone change.
