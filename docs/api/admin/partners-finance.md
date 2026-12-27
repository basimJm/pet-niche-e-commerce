# Admin: suppliers, delivery companies, finance, dashboard



## 10.11 Suppliers

All routes need the admin token. Supplier data is private and never appears in customer responses. Lists accept `page`, `limit`, `sort`, `search`, `isActive`. Money is integer fils. The WhatsApp number is returned as a number only; the admin app builds the chat link.

| Method | Path | Request | Notes |
| --- | --- | --- | --- |
| GET | `/admin/suppliers` | list query | Paginated suppliers. |
| POST | `/admin/suppliers` | `{ name, company?, contactPerson?, phone?, whatsapp?, email?, address?, isActive?, notes? }` | `201`. Phones are E.164. |
| GET | `/admin/suppliers/:id` | | Supplier plus `productCount`, `outstanding {orders, amount}`, `paid {orders, amount}`, `performance {orders, delivered, problemOrders, problemRate}`. |
| PATCH | `/admin/suppliers/:id` | any body field | |
| DELETE | `/admin/suppliers/:id` | | `409 RESOURCE_IN_USE` when the supplier has products or orders; deactivate instead (`isActive: false`). Inactive suppliers cannot be assigned to new products. |
| GET | `/admin/suppliers/:id/products` | `page`, `limit` | `id, name, price, supplierCost, stock, status`. |
| GET | `/admin/suppliers/:id/payments` | `page`, `limit`, `status` (`PENDING`/`SETTLED`), `from`, `to` | Per (order, supplier) payables, see 10.13. |

Errors: `401 UNAUTHENTICATED`, `422 VALIDATION_FAILED`, `404 RESOURCE_NOT_FOUND`, `409 RESOURCE_IN_USE`.

## 10.12 Delivery companies

| Method | Path | Request | Notes |
| --- | --- | --- | --- |
| GET | `/admin/delivery-companies` | `page`, `limit`, `sort`, `search`, `isActive` | |
| POST | `/admin/delivery-companies` | `{ name, phone?, notes?, isActive? }` | `201`. |
| GET | `/admin/delivery-companies/:id` | | Includes `zoneCosts: [{ areaId, cost }]` and `balance { count, amount, payableCount, payable, net }`: `amount` is what the company still owes the store for delivered shipments, `payable` is what the store owes it for failed attempts, `net = amount - payable`. |
| PATCH | `/admin/delivery-companies/:id` | any body field | |
| DELETE | `/admin/delivery-companies/:id` | | `409 RESOURCE_IN_USE` once any delivery attempt used it. |
| PUT | `/admin/delivery-companies/:id/zone-costs/:areaId` | `{ "cost": 150 }` | Sets or replaces the cost for an area. `422 CATALOG_REFERENCE_INVALID` for an unknown area. |
| DELETE | `/admin/delivery-companies/:id/zone-costs/:areaId` | | |
| GET | `/admin/delivery-companies/:id/settlements` | `page`, `limit`, `status`, `from`, `to` | Delivered shipments and failed-attempt charges, see 10.13. `meta.pending` is the same balance object as above. |

The zone cost is a reference value for the admin. The cost actually charged is the `cost` sent with `DELIVERY_ASSIGNED` or `DELIVERY_FAILED`.

## 10.13 Finance

Date parameters `from` and `to` are local days (`YYYY-MM-DD`, inclusive) in `REPORT_TIMEZONE` (default `Asia/Amman`). `from` after `to` returns `422 VALIDATION_FAILED`. Defaults to the last `DASHBOARD_DEFAULT_RANGE_DAYS` days.

Formulas (all integer fils):
- Gross sales = sum(original price x quantity). Discounts = sum((original - sale) x quantity). Net sales = gross - discounts.
- Profit = net sales - refunds - supplier cost + supplier refunds + (delivery fee - delivery cost).
- An order is counted when it was delivered (`deliveredAt`), even if later returned or refunded. Everything of that order is attributed to the delivery day.
- A never-delivered order counts no sales. Each non-voided failed delivery attempt with a cost is a loss at the attempt end time, even if the order is cancelled later.
- Returns are reported separately: `afterDelivery` and `deliveryFailed`.
- A failed attempt collects no cash, so its cost is owed to the delivery company. It appears as a `PAY` row in the company's balance and can be settled alone or netted against delivered shipments. Settling only moves money: the cost already reduced profit when the attempt failed, so it is never deducted twice.
- Series (report and dashboard) contain every bucket of the range; periods without activity are zero.

| Method | Path | Request | Response |
| --- | --- | --- | --- |
| GET | `/admin/finance/report` | `from`, `to`, `bucket` (`day`/`week`/`month`) | `{ totals { gross, discounts, netSales, refunds, supplierCost, supplierRefunds, shippingRevenue, deliveryCost, failedDeliveryLoss, profit }, deliveredOrders, returns { afterDelivery { orders, refunded }, deliveryFailed { orders, deliveryLoss } }, supplierPaymentsMade, deliverySettlementsReceived, deliverySettlementsPaid, series: [...], pendingSupplierPayments {count, amount}, pendingDeliverySettlements {count, amount, payableCount, payable, net}, timeZone }`. Every bucket of the range is present; empty ones are zero. |
| GET | `/admin/finance/supplier-payments` | `page`, `limit`, `status`, `supplierId`, `from`, `to` | Rows `{ orderId, orderNumber, supplierId, supplierName, amountDue, status, paidAmount?, paidAt?, reference? }`. `meta.pending {count, amount}`. |
| POST | `/admin/finance/supplier-payments/:orderId/:supplierId` | `{ amount?, reference?, note? }` | `201`. Amount defaults to the amount due (the supplier's item costs minus supplier refunds). `422 FINANCE_NOT_SETTLEABLE` before delivery, `409 FINANCE_ALREADY_SETTLED`. |
| DELETE | `/admin/finance/supplier-payments/:orderId/:supplierId` | | Undo. `404 RESOURCE_NOT_FOUND` when none is recorded. |
| GET | `/admin/finance/delivery-settlements` | `page`, `limit`, `status`, `companyId`, `direction` (`RECEIVE`/`PAY`), `from`, `to` | Rows `{ orderId, orderNumber, attemptId, companyId, direction, expected, status, receivedAmount?, receivedAt?, netGroupId? }`. `RECEIVE`: a delivered shipment, the company hands over cash. `PAY`: a failed attempt with a cost, the store owes the company. `meta.pending` is `{ count, amount, payableCount, payable, net }`. |
| POST | `/admin/finance/delivery-settlements/:orderId/:attemptId` | `{ amount?, note? }` | `201`. `RECEIVE` expected = order total - that attempt's delivery cost (the courier collects cash and keeps its fee); `PAY` expected = the failed attempt's cost. `422 FINANCE_NOT_SETTLEABLE` for any other attempt, `409 FINANCE_ALREADY_SETTLED`. |
| POST | `/admin/finance/delivery-companies/:companyId/net-settlement` | `{ note? }` | `201` `{ companyId, netGroupId, shipments, failedAttempts, received, paid, net }`. Settles every pending shipment and failed-attempt charge of the company at once. `net > 0`: the company hands over that amount; `net < 0`: the store pays the company. Repeating it settles nothing new. |
| DELETE | `/admin/finance/delivery-settlements/:orderId/:attemptId` | | Undo. |

Pending balances are all-time, not limited to the report period. Supplier payables exist only for delivered orders.

## 10.14 Dashboard

| Method | Path | Request | Response |
| --- | --- | --- | --- |
| GET | `/admin/dashboard/cards` | `from`, `to` | `{ revenue (net sales), netProfit, orders { total, pending, confirmed, preparing, inDelivery, delivered, deliveryFailed, cancelled, returned, refunded }, pendingSupplierPayments, pendingDeliverySettlements }`. Order counts use the creation date and the groups cover every status once (`cancelled` includes `REJECTED`). |
| GET | `/admin/dashboard/charts` | `from`, `to`, `bucket`, `top` | `{ revenueOverTime, ordersOverTime, salesByProduct, salesByCategory, ordersByStatus, profitVsSupplierCost, bucket, timeZone }`. `top` (default `DASHBOARD_TOP_ITEMS`) limits the product and category charts. |

Errors for 10.13 and 10.14: `401 UNAUTHENTICATED`, `422 VALIDATION_FAILED`, `404 RESOURCE_NOT_FOUND`.
