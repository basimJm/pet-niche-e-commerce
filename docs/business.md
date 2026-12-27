# Business Specification: Niche E-commerce Brand Store

The single source of truth for business rules. Each `##` section can be read alone. Technical rules live elsewhere: the order state table in [api/order-state-machine.md](api/order-state-machine.md) and the system design in [architecture.md](architecture.md).

Brand name and niche are not decided yet. Keep them in configuration; never hardcode them.

## 1. Model
- A niche brand selling online in Jordan. Currency: JOD (3 decimal places; store money as integer fils).
- No warehouse. Goods stay with suppliers. The admin coordinates each order manually.
- Payment: cash on delivery only.
- Languages: Arabic and English.
- Apps: customer website, admin panel (both Next.js), one NestJS API.
- One admin (the owner). Design so roles can be added later.

## 2. Customer
**Browsing without login:** home, catalog, product pages, search, static pages.
**Login required:** cart, wishlist, checkout, orders, tracking, reviews.

- **Home:** hero banners with CTA (admin-managed), best sellers (delivered quantity over a configurable period), new arrivals, recommended (admin flag, filled with products from categories of the customer's past orders and wishlist).
- **Catalog:** categories, product cards, sorting, filters (price range, availability), pagination.
- **Product:** image gallery, optional video, color and size variants (images change with color), stock availability, quantity selector, add to cart, buy now, ratings and reviews, related products.
- **Search:** autocomplete, suggestions, recent searches (stored on the server for logged-in users only), popular searches (aggregated counter), results, no-results state.
- **Account:** register/login by phone (+962 default) with WhatsApp OTP. First name, last name, phone, address. Multiple addresses.
- **Address:** country (Jordan preselected), city, area, building, apartment, details, optional GPS location.
- **Cart:** items, update quantity, remove, subtotal, delivery fee by area, total.
- **Checkout:** prefilled customer info, choose/edit/add address, order summary, confirm.
- **After ordering:** my orders, status timeline, system-generated order number, optional carrier tracking number entered by the admin (own orders only, logged in).
- **Notifications (on the website):** offers, order status changes, request to rate.
- **Pages:** contact, about, FAQ, shipping policy, return policy, privacy, terms.

## 3. Order lifecycle

### 3.1 Main flow
NEW > CONFIRMED > SUPPLIER_ASSIGNED > SUPPLIER_ACCEPTED > PREPARING > READY_FOR_PICKUP > DELIVERY_ASSIGNED > SHIPPED > ON_DELIVERY > DELIVERED

Side states: REJECTED, CANCELLED, DELIVERY_FAILED, RETURNED, REFUNDED.

After DELIVERY_FAILED the admin may retry (back to DELIVERY_ASSIGNED) or mark the order RETURNED. The admin decides whether returned quantity goes back to stock. The approved transition table is in [api/order-state-machine.md](api/order-state-machine.md).

Every status change is a conditional update on the current status, so a customer cancel and an admin action cannot both succeed.

### 3.2 Multi-supplier orders
Each supplier has its own fulfillment status (ASSIGNED, ACCEPTED, PREPARING, READY, DECLINED). The order status advances only when all suppliers reach that step. Once any supplier starts preparing, the customer can no longer cancel, even if the order later goes back to SUPPLIER_ASSIGNED.

### 3.3 Supplier declines or runs out
- The admin switches the supplier and cost on the affected items without cancelling. The customer's price does not change, and the order returns to SUPPLIER_ASSIGNED (even from PREPARING or READY_FOR_PICKUP). Stock stays correct for both products.
- A switch is also allowed while the order is SUPPLIER_ASSIGNED (the usual case when a supplier declines); the status stays SUPPLIER_ASSIGNED.
- On CANCELLED or REJECTED, stock restore is on by default but the admin can turn it off per item. For items whose supplier status is DECLINED it defaults to off.

### 3.4 Refunds, returns and corrections
- A REFUNDED order can move to RETURNED once if goods come back after the refund. Total refunds can never exceed the amount paid.
- The admin can "correct the last status" with a required reason. It is logged and reverses stock, finance and notification effects. It is not allowed for CANCELLED or REJECTED.

### 3.5 Customer-facing statuses
Customer sees: Received > Confirmed > Preparing > On the way > Delivered (plus the side states as they are):
- NEW = Received
- CONFIRMED, SUPPLIER_ASSIGNED, SUPPLIER_ACCEPTED = Confirmed
- PREPARING, READY_FOR_PICKUP, DELIVERY_ASSIGNED = Preparing
- SHIPPED, ON_DELIVERY = On the way
- DELIVERED = Delivered

The customer-facing status never moves backwards after a switch. If the customer saw "Preparing" it stays, and no status notification is sent for the internal step back. Explicit admin corrections are exempt.

### 3.6 Rules
- The customer cannot cancel from PREPARING onward. The admin can.
- Cancelled or rejected orders return their quantity to stock.
- Returned items are restocked only if the admin chooses to.
- On ON_DELIVERY the customer sees the delivery person's name and phone. Hidden before and after.
- All status updates are manual. No delivery company API for now.

## 4. Products and suppliers
- Each product belongs to exactly one supplier. The same item from another supplier is a separate product with different content, price, cost and stock.
- Quantity is a number the admin maintains per variant.
- Product status: draft, active, out_of_stock, archived.
- Product has price, optional discount (percentage or fixed amount, with optional start and end dates), supplier cost (private), SEO title, description, keywords.
- An order may contain items from several suppliers. It is still ONE order and ONE shipment. Items are consolidated before delivery.
- If a supplier runs out after ordering, the admin contacts the customer and either cancels or switches the supplier and cost on that order item.
- Suppliers have an active flag; they cannot be deleted once used.

## 5. Delivery
- Zones: city and area. Each zone has one fixed customer delivery fee.
- Each delivery company has its own cost per zone. Companies have an active flag; they cannot be deleted once used.
- The customer fee stays fixed even for multi-supplier orders. The admin records the actual delivery cost on the order.
- The admin records the delivery person (name, phone) per shipment.
- If the customer does not receive the order, the store bears the delivery cost.

### Delivery company balance
- Failed delivery attempts collect no cash; their cost is owed to the company. It shows in the company balance, can be settled alone or netted against delivered shipments, and never reduces profit a second time (it already did when the attempt failed).

## 6. Money
Example: price 40, supplier cost 20, delivery fee 4. Customer pays 44. The courier keeps 4 and remits 40. The store pays the supplier 20. Profit 20.

### 6.1 Formulas
- Gross sales = sum of (original price x quantity).
- Discounts = sum of (original price - sale price) x quantity.
- Net sales = Gross sales - Discounts. The dashboard "Revenue" card shows Net sales.
- Profit = Net sales - refunds - supplier cost + supplier refunds + (customer delivery fee - actual delivery cost).
- Delivery cost of an order = sum of the costs of all its delivery attempts.
- Each order item snapshots price, cost and supplier at order time.

### 6.2 What counts
- Orders that were delivered are counted, even if later returned or refunded (the refund is then subtracted). An order counts as sales once delivered; all its amounts are attributed to the delivery day (reports in Asia/Amman, configurable).
- A failed order that was never delivered counts no sales; the cost of every delivery attempt is a loss, even if the order is cancelled later.
- Reports separate "returned after delivery" from "returned because delivery failed".
- Time series include empty periods as zero.
- No expenses module. Ads and other costs are tracked outside the system.

### 6.3 Payables, settlements and refunds
- Two independent tracks besides order status: delivery settlement (pending/received) tracked per shipment, and supplier payment (pending/paid) tracked per (order, supplier).
- Supplier payables exist per (order, supplier) for delivered orders: item cost minus supplier refunds.
- Delivery settlements exist per delivered shipment: expected = order total - that attempt's cost.
- Refunds are manual (CliQ or wallet), full or partial with an amount set by the admin, and recorded by the admin. Recording a supplier refund is optional.

## 7. Admin panel
- **Login:** email and password. Every new order also emails the admin.
- **Dashboard:** total revenue (net sales), net profit, orders (total, pending, confirmed, in delivery, delivered, cancelled, returned), pending supplier payments, pending delivery settlements.
- **Charts:** revenue over time, orders over time, sales by product, sales by category, orders by status, profit vs supplier cost.
- **Products:** CRUD, categories, variants, images, pricing, discounts, stock, SEO, status, supplier.
- **Orders:** customer info, items, cost, price, delivery fee, payment info, supplier, delivery company, timeline, internal notes, financial summary. Actions: confirm, reject, assign supplier, contact supplier (WhatsApp link), accepted, preparing, ready, assign delivery, create shipment, shipped, on delivery, delivered, cancel, return, refund.
- **Suppliers:** name, company, contact person, phone, WhatsApp, email, address, status, internal notes, products, pricing, availability, order history, payment history, outstanding balance, performance metrics.
- **Delivery companies:** info, cost per zone, settlements.
- **Customers:** list, profile, contacts, addresses, order and return history, total spending, notes, tags, block/unblock.
- **Content:** hero banners, static pages.
- **Notifications:** broadcast offers to customers.
- **Finance:** gross sales, net sales, shipping revenue, refunds, supplier payments, delivery settlements, profit.

## 8. Reviews
Any registered customer may rate and review a published product (a purchase is not required): one review per customer and product, rating 1 to 5. The customer can edit but not delete it. Delivered buyers get a "verified buyer" flag, computed when reading. The admin can hide and unhide a review.

- Hidden reviews are excluded from lists, the average and the count, and editing does not unhide them.
- The product rating (average to two decimals, count) is written in the same transaction as the review change, which queues a search sync.
- Delivery of an order asks the customer to rate it (notification `order.rate`); a correction of that delivery withdraws it.

## 9. Notifications, banners and pages
- Admin offers are broadcast to every active (not blocked) customer in the background through the outbox and a queue; each customer gets one notification, even when the job is retried.
- Banners: title, optional subtitle, one image, optional call-to-action (label plus a link the admin enters), display order and an active flag. No scheduling.
- Pages: the fixed set contact, about, faq, shipping-policy, return-policy, privacy, terms; Markdown in both languages; published or not; never deleted.

## 10. Settings (database)
Maximum quantity per item and minimum order value are database settings, not constants.

## 11. Infrastructure notes
- Node 26 with an `.nvmrc` file.
- Cloudflare cache purge needs the Zone ID and API token in env.

## 12. Later (do not build now)
Coupons and promotions, admin roles, delivery company APIs.
