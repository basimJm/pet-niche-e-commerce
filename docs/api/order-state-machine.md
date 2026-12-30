# Order state machine (approved v2)

Used by both apps. Business meaning: [../business.md](../business.md) section 3.

# 11. Order state machine (approved v2)

Every change is written to the order timeline with actor (customer, admin or system), time and, for admin actions, the reason when one is required. Any transition not in this table is rejected with `409 ORDER_INVALID_TRANSITION`.

## 11.1 Per-supplier fulfillment

An order can hold items from several suppliers. Each supplier of the order has its own fulfillment status: `ASSIGNED`, `ACCEPTED`, `PREPARING`, `READY`, `DECLINED`. The admin updates them one supplier at a time. The order status follows them automatically (system move, same conditional update, actor = the admin who changed the supplier): it advances to a step only when **every** supplier has reached it, and never moves forward while any supplier is `DECLINED`.

| Order status | Reached when |
| --- | --- |
| `SUPPLIER_ASSIGNED` | the admin assigns the order (every supplier `ASSIGNED`) |
| `SUPPLIER_ACCEPTED` | every supplier is `ACCEPTED` or later |
| `PREPARING` | every supplier is `PREPARING` or later |
| `READY_FOR_PICKUP` | every supplier is `READY` |

`preparationStarted` becomes true when ANY supplier reaches `PREPARING`, and it never goes back to false (even if the order later returns to `SUPPLIER_ASSIGNED`). The customer can cancel only while it is false.

## 11.2 Transition table

| From | Allowed next states | Who | Side effects |
| --- | --- | --- | --- |
| `NEW` | `CONFIRMED`, `REJECTED`, `CANCELLED` | admin; customer may `CANCELLED` | `REJECTED`/`CANCELLED`: stock restored once (per item, see 11.8) |
| `CONFIRMED` | `SUPPLIER_ASSIGNED`, `REJECTED`, `CANCELLED` | admin; customer may `CANCELLED` | same restore |
| `SUPPLIER_ASSIGNED` | `SUPPLIER_ACCEPTED` (auto), `SUPPLIER_ASSIGNED` (supplier switch, status unchanged), `REJECTED`, `CANCELLED` | admin; customer may `CANCELLED` only while `preparationStarted` is false | same restore |
| `SUPPLIER_ACCEPTED` | `PREPARING` (auto), `SUPPLIER_ASSIGNED` (supplier switch), `CANCELLED` | admin; customer may `CANCELLED` only while `preparationStarted` is false | same restore |
| `PREPARING` | `READY_FOR_PICKUP` (auto), `SUPPLIER_ASSIGNED` (supplier switch), `CANCELLED` | admin only | `CANCELLED`: stock restored once |
| `READY_FOR_PICKUP` | `DELIVERY_ASSIGNED`, `SUPPLIER_ASSIGNED` (supplier switch), `CANCELLED` | admin only | `DELIVERY_ASSIGNED` needs a delivery company |
| `DELIVERY_ASSIGNED` | `SHIPPED`, `CANCELLED` | admin only | stock restored once; attempt costs already recorded stay a loss |
| `SHIPPED` | `ON_DELIVERY`, `DELIVERY_FAILED` | admin | `ON_DELIVERY` needs the delivery person's name and phone |
| `ON_DELIVERY` | `DELIVERED`, `DELIVERY_FAILED` | admin | `DELIVERED` makes the order count in sales |
| `DELIVERY_FAILED` | `DELIVERY_ASSIGNED` (retry), `RETURNED` | admin | each attempt's delivery cost is kept and summed; `RETURNED` carries the admin `restock` choice |
| `DELIVERED` | `RETURNED`, `REFUNDED` | admin | `RETURNED` carries the `restock` choice |
| `RETURNED` | `REFUNDED` | admin | - |
| `REFUNDED` | `RETURNED` (once per order) | admin | goods came back after a refund; carries the `restock` choice |
| `REJECTED`, `CANCELLED` | none (final) | - | - |

`REJECTED` is possible only while no supplier has accepted (statuses `NEW`, `CONFIRMED`, `SUPPLIER_ASSIGNED`). After `SHIPPED` an order cannot be cancelled; a failed handover goes through `DELIVERY_FAILED`. A supplier switch is not offered once the order is `DELIVERY_ASSIGNED` or later, because the goods are already consolidated.

## 11.3 Supplier declines or runs out (switch supplier)

The admin marks the supplier `DECLINED`, then switches the affected items without cancelling the order. For each item the admin gives the replacement product and variant (a replacement from another supplier is a separate product) and the new supplier cost (defaulting to that product's cost). In ONE transaction:
- The replacement variant's stock is decremented conditionally (never below zero; `409 INSUFFICIENT_STOCK` otherwise).
- The old variant's stock is restored by the item quantity unless the admin sets `restoreOldStock: false`. When the item's supplier is `DECLINED` the default is off (send `true` to restore).
- The item keeps the original name, variant label, original price and sale price the customer saw; the customer's total never changes. Only the fulfillment product, supplier and supplier cost are replaced (the old values are kept in the item's switch history), so profit uses the new cost.
- The new supplier starts `ASSIGNED`; suppliers that were already ahead keep their own status, and the order returns to `SUPPLIER_ASSIGNED` (from `SUPPLIER_ACCEPTED`, `PREPARING` or `READY_FOR_PICKUP`) until all suppliers catch up again.
- Search sync events are written for both products. `preparationStarted` stays as it was, so a customer who could not cancel before still cannot.

## 11.4 Refunds

Refunds are amounts recorded by the admin (full or partial) on `DELIVERED`, `RETURNED` or `REFUNDED` orders. The total of all refunds of an order can never exceed the amount the customer paid (items after discount plus the delivery fee), else `422 REFUND_EXCEEDS_PAID`. A refund alone does not change the status; the admin makes the move to `REFUNDED`. A supplier refund is optional and recorded separately.

## 11.5 Correct last status (admin)

`POST /admin/orders/:id/correct-status` with a required `reason`. It undoes the last real status change and writes a `CORRECTION` timeline entry (actor, time, reason, the status it came from and went back to). Each timeline entry stores what it changed, so the correction reverses exactly those effects:
- **Stock:** quantities restored by that change are taken back with a conditional decrement; quantities taken are given back. If the stock is no longer enough, the correction is refused with `409 CORRECTION_NOT_SAFE`.
- **Finance:** refunds, delivery-attempt costs, supplier fulfillment steps and `restock` choices recorded by that change are voided with reversing entries (nothing is deleted), so reports stay auditable.
- **Notifications:** the customer notification sent by that change is retracted (hidden from the list); no new notification is sent unless the admin chooses to notify.
- Search sync events are written for every product whose stock changed.

Not allowed when the current status is `CANCELLED` or `REJECTED`. It cannot be repeated back to back: a correction is possible only when the latest timeline entry is a real transition, not another correction.

## 11.6 Concurrency

Every transition, including the customer cancel, is one conditional update on the order's current status (and `preparationStarted` for customer cancels, plus a version counter for supplier changes). If a customer cancel and an admin action race, exactly one succeeds; the other gets `409 ORDER_STATE_CHANGED` and is not applied.

## 11.7 Money and reporting rules

- Delivery costs of failed attempts stay counted as a loss even if the order is cancelled later.
- Every return is tagged `returnKind`: `AFTER_DELIVERY` (the order had been `DELIVERED`, including a return after a refund) or `DELIVERY_FAILED` (it never reached the customer). Reports and the dashboard show them separately. `AFTER_DELIVERY` orders keep their sales and subtract refunds; `DELIVERY_FAILED` orders count no sales and only their delivery cost as a loss.
- Stock is restored exactly once per cause, guarded by flags on the order. `CANCELLED`/`REJECTED` restore automatically; returns restore only when `restock` is true.
- Customer-facing labels follow the mapping in [business.md](../business.md) section 3.

## 11.8 Extra rules (approved)

1. **Switch in `SUPPLIER_ASSIGNED`.** A switch is also allowed while the order is `SUPPLIER_ASSIGNED`; the status stays `SUPPLIER_ASSIGNED`. This is the usual case when a supplier declines.
2. **Stock restore on `CANCELLED`/`REJECTED`.** On by default per item. The admin can turn it off per item with `restockItems: { "<itemId>": false }`. For items whose supplier is `DECLINED` the default is off (send `true` to restore). Restoring happens once: an item is no longer "held" afterwards.
3. **Customer-facing status never goes backwards after a switch.** The order stores the highest main-flow step the customer has seen. If the customer saw `PREPARING`, a switch that moves the internal status back to `SUPPLIER_ASSIGNED` still shows `PREPARING` and sends no status notification. Explicit admin corrections (`correct-status`) are exempt: they restore the earlier displayed status and notify only when `notify: true`. Side states (`CANCELLED`, `DELIVERY_FAILED`, ...) are always shown as they are.

## 11.9 Stock reservation

Every variant has two counts: `available` (what the storefront and search sell from; stored and returned as `quantity` too) and `reserved` (held for orders that are not delivered yet). Neither is ever negative. Every change writes a row in the stock ledger (`stock_movements`: type, order, item, variant, quantity, available/reserved before and after, actor, time) inside the same transaction.

| Event | available | reserved | Ledger type |
| --- | --- | --- | --- |
| Customer confirms the order (conditional on `available >= quantity`, else `409 INSUFFICIENT_STOCK`) | -q | +q | `reserve` |
| `DELIVERED` | - | -q | `consume` |
| `CANCELLED` / `REJECTED` with restock (default) | +q | -q | `release` |
| `CANCELLED` / `REJECTED` without restock (`restockItems[item]=false`, or a declined supplier) | - | -q | `writeoff` |
| `DELIVERY_FAILED` | - | - | nothing changes: it stays reserved until a retry or the return |
| `RETURNED` from `DELIVERY_FAILED` with `restock` | +q | -q | `release` |
| `RETURNED` from `DELIVERY_FAILED` without `restock` | - | -q | `writeoff` |
| `RETURNED` after delivery with `restock` | +q | - | `restock` |
| `RETURNED` after delivery without `restock` | - | - | nothing |
| Supplier switch | old variant as for a cancel (`release`, or `writeoff` when not restoring); new variant -q | new variant +q | `reserve` |
| `correct-status` | both deltas of the undone change are inverted | | `correction`; refused with `409 CORRECTION_NOT_SAFE` when a guard fails |
| Admin edits `available` | set to the new value | unchanged | `admin_adjust` |

Admin order items carry `stockReserved`: true while the item sits in `reserved`. The admin edits `available` only (`PATCH /admin/products/:id/variants/:variantId` with `available`, or its alias `quantity`); `reserved` is rejected, and a variant with reserved units cannot be removed (`409 RESOURCE_IN_USE`). Orders created before reservations are converted by `npm run migrate:reservations` (idempotent; it also recomputes `reserved` from the open orders).
