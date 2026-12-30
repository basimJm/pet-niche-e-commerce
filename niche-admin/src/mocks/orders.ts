import { failure, ok, page, type MockContext } from '@niche/api-client/mocks';
import type { AdminComponents } from '@niche/api-client';
import { ADMIN, customerStatusOf, iso, type OrderStatus, type Store } from './seed';

type S = AdminComponents['schemas'];
type Order = S['AdminOrder'];
export type Body = Record<string, any>;

/** Moves an admin may make by hand. Supplier steps (accepted, preparing, ready) happen through supplier updates. */
const NEXT: Record<OrderStatus, OrderStatus[]> = {
  NEW: ['CONFIRMED', 'REJECTED', 'CANCELLED'],
  CONFIRMED: ['SUPPLIER_ASSIGNED', 'REJECTED', 'CANCELLED'],
  SUPPLIER_ASSIGNED: ['REJECTED', 'CANCELLED'],
  SUPPLIER_ACCEPTED: ['CANCELLED'],
  PREPARING: ['CANCELLED'],
  READY_FOR_PICKUP: ['DELIVERY_ASSIGNED', 'CANCELLED'],
  DELIVERY_ASSIGNED: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['ON_DELIVERY', 'DELIVERY_FAILED'],
  ON_DELIVERY: ['DELIVERED', 'DELIVERY_FAILED'],
  DELIVERY_FAILED: ['DELIVERY_ASSIGNED', 'RETURNED'],
  DELIVERED: ['RETURNED', 'REFUNDED'],
  RETURNED: ['REFUNDED'],
  REFUNDED: ['RETURNED'],
  REJECTED: [],
  CANCELLED: [],
};

const SUPPLIER_ORDER = ['ASSIGNED', 'ACCEPTED', 'PREPARING', 'READY'] as const;
const FOLLOWS: Record<string, OrderStatus> = { ACCEPTED: 'SUPPLIER_ACCEPTED', PREPARING: 'PREPARING', READY: 'READY_FOR_PICKUP' };

export const validation = (details: { field: string; rule: string; message: string }[]) =>
  failure(422, 'VALIDATION_FAILED', 'Some of the submitted data is not valid.', details);

export const missingFields = (body: Body, fields: string[]) =>
  fields.filter((field) => body[field] === undefined || body[field] === '').map((field) => ({ field, rule: 'required', message: `${field} is required.` }));

const push = (order: Order, entry: Partial<S['AdminOrderTimelineEntry']> & Pick<S['AdminOrderTimelineEntry'], 'kind' | 'to'>) => {
  order.timeline.push({ id: `t-${order.id}-${order.timeline.length}`, at: iso(0), actor: { type: 'admin', id: ADMIN.id }, customerStatus: customerStatusOf(order.status), ...entry });
  order.version += 1;
  order.updatedAt = iso(0);
};

const setStatus = (order: Order, to: OrderStatus, extra: Partial<S['AdminOrderTimelineEntry']> = {}) => {
  const from = order.status;
  order.status = to;
  order.customerStatus = customerStatusOf(to);
  if (to === 'DELIVERED') order.deliveredAt = iso(0);
  if (to === 'RETURNED') order.returnKind = from === 'DELIVERY_FAILED' ? 'DELIVERY_FAILED' : 'AFTER_DELIVERY';
  push(order, { kind: 'STATUS', from, to, ...extra });
};

const currentAttempt = (order: Order) => order.deliveryAttempts.filter((a) => !a.voided).at(-1);

/** The admin transition endpoint: validates the state machine and the data each target needs. */
export function transition(store: Store, order: Order, body: Body): Response {
  const to = body.to as OrderStatus;
  if (!NEXT[order.status].includes(to)) return failure(409, 'ORDER_INVALID_TRANSITION', `Cannot move from ${order.status} to ${to}.`);
  const required: { field: string; rule: string; message: string }[] = [];
  if (to === 'DELIVERY_ASSIGNED' && !store.companies.some((c) => c.id === body.companyId)) required.push({ field: 'companyId', rule: 'required', message: 'A delivery company is required.' });
  if (to === 'ON_DELIVERY') required.push(...missingFields(body, ['personName', 'personPhone']).map((d) => d));
  if (required.length) return failure(422, 'ORDER_REQUIREMENT_MISSING', 'Some required details are missing.', required);

  if (to === 'DELIVERY_ASSIGNED') {
    order.deliveryAttempts.push({
      id: `attempt-${order.id}-${order.deliveryAttempts.length + 1}`, number: order.deliveryAttempts.length + 1, companyId: body.companyId, cost: body.cost ?? 0,
      trackingNumber: body.trackingNumber ?? null, personName: null, personPhone: null, outcome: 'PENDING', createdAt: iso(0), endedAt: null, voided: false,
    });
    order.deliveryCostTotal = order.deliveryAttempts.reduce((sum, a) => sum + a.cost, 0);
  }
  const attempt = currentAttempt(order);
  if (to === 'ON_DELIVERY' && attempt) Object.assign(attempt, { personName: body.personName, personPhone: body.personPhone });
  if (to === 'DELIVERED' && attempt) Object.assign(attempt, { outcome: 'DELIVERED', endedAt: iso(0) });
  if (to === 'DELIVERY_FAILED' && attempt) Object.assign(attempt, { outcome: 'FAILED', endedAt: iso(0), cost: body.cost ?? attempt.cost });
  if (to === 'SUPPLIER_ASSIGNED') for (const supplier of order.suppliers) supplier.status = 'ASSIGNED';
  if (to === 'RETURNED' && order.status === 'REFUNDED') order.refundedReturnUsed = true;
  if (['CANCELLED', 'REJECTED', 'RETURNED'].includes(to)) for (const item of order.items) { item.stockHeld = false; item.stockReserved = false; }
  setStatus(order, to, { reason: body.reason ?? null });
  return ok(order);
}

/** One supplier moves a step forward (or declines); the order follows once every supplier reached the step. */
export function supplierStep(order: Order, supplierId: string, status: string): Response {
  const supplier = order.suppliers.find((s) => s.supplierId === supplierId);
  if (!supplier) return failure(404, 'RESOURCE_NOT_FOUND', 'Supplier not found on this order.');
  const from = SUPPLIER_ORDER.indexOf(supplier.status as (typeof SUPPLIER_ORDER)[number]);
  const to = SUPPLIER_ORDER.indexOf(status as (typeof SUPPLIER_ORDER)[number]);
  const allowed = status === 'DECLINED' ? supplier.status !== 'DECLINED' : to === from + 1;
  if (!allowed || order.status === 'NEW' || order.status === 'CONFIRMED') return failure(409, 'ORDER_INVALID_TRANSITION', 'That supplier step is not allowed now.');
  supplier.status = status as typeof supplier.status;
  if (status === 'PREPARING') order.preparationStarted = true;
  push(order, { kind: 'SUPPLIER', to: order.status, note: `${supplierId}: ${status}` });
  const target = FOLLOWS[status];
  const reached = order.suppliers.every((s) => s.status !== 'DECLINED' && s.status !== null && SUPPLIER_ORDER.indexOf(s.status) >= to);
  if (target && reached) setStatus(order, target, { actor: { type: 'system', id: ADMIN.id } });
  return ok(order);
}

export function switchSupplier(store: Store, order: Order, body: Body): Response {
  if (!['SUPPLIER_ASSIGNED', 'SUPPLIER_ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(order.status)) {
    return failure(409, 'ORDER_INVALID_TRANSITION', 'A supplier switch is not offered in this status.');
  }
  for (const entry of body.items as Body[]) {
    const item = order.items.find((i) => i.id === entry.itemId);
    const product = store.products.find((p) => p.id === entry.productId && p.variants.some((v) => v.id === entry.variantId));
    if (!item || !product) return failure(422, 'CATALOG_REFERENCE_INVALID', 'The replacement product or variant does not exist.');
    item.switches.push({ at: iso(0), adminId: ADMIN.id, fromProductId: item.fulfillProductId, fromVariantId: item.fulfillVariantId, fromSupplierId: item.supplierId, fromSupplierCost: item.supplierCost, reason: body.reason ?? null });
    Object.assign(item, { fulfillProductId: product.id, fulfillVariantId: entry.variantId, supplierId: product.supplierId, supplierCost: entry.supplierCost ?? product.supplierCost });
  }
  const ids = [...new Set(order.items.map((i) => i.supplierId))];
  order.suppliers = ids.map((supplierId) => ({ supplierId, status: 'ASSIGNED' as const }));
  const before = order.status;
  order.status = 'SUPPLIER_ASSIGNED';
  push(order, { kind: 'SWITCH', from: before, to: 'SUPPLIER_ASSIGNED', reason: body.reason ?? null });
  return ok(order);
}

export function refund(order: Order, body: Body): Response {
  if (!['DELIVERED', 'RETURNED', 'REFUNDED'].includes(order.status)) return failure(409, 'ORDER_INVALID_TRANSITION', 'Refunds are recorded on delivered or returned orders.');
  if (order.refundedAmount + body.amount > order.total) return failure(422, 'REFUND_EXCEEDS_PAID', 'The refund is more than the amount paid.');
  order.refunds.push({ id: `refund-${order.id}-${order.refunds.length + 1}`, amount: body.amount, supplierRefund: body.supplierRefund ?? 0, supplierId: body.supplierId ?? null, note: body.note ?? null, at: iso(0), adminId: ADMIN.id, voided: false });
  order.refundedAmount += body.amount;
  push(order, { kind: 'REFUND', to: order.status, note: body.note ?? null });
  return ok(order);
}

export function correct(order: Order): Response {
  const last = order.timeline.at(-1) as S['AdminOrderTimelineEntry'];
  if (['CANCELLED', 'REJECTED'].includes(order.status) || last.kind === 'CORRECTION' || last.kind === 'CREATED') {
    return failure(409, 'CORRECTION_NOT_SAFE', 'The last change cannot be corrected safely.');
  }
  const back = (last.from ?? 'NEW') as OrderStatus;
  const from = order.status;
  order.status = back;
  order.customerStatus = customerStatusOf(back);
  if (from === 'DELIVERED') order.deliveredAt = null;
  push(order, { kind: 'CORRECTION', from, to: back, corrects: last.id });
  return ok(order);
}

export const shipment = (order: Order, body: Body): Response => {
  const attempt = currentAttempt(order);
  if (!attempt) return failure(409, 'ORDER_INVALID_TRANSITION', 'The order has no delivery attempt yet.');
  Object.assign(attempt, Object.fromEntries(['cost', 'trackingNumber', 'personName', 'personPhone'].filter((key) => body[key] !== undefined).map((key) => [key, body[key]])));
  order.deliveryCostTotal = order.deliveryAttempts.reduce((sum, a) => sum + a.cost, 0);
  return ok(order);
};

export const listItem = (order: Order): S['AdminOrderListItem'] => ({
  id: order.id, orderNumber: order.orderNumber, customerId: order.customerId, customerName: order.customerName, customerPhone: order.customerPhone, deliveryAreaName: order.deliveryAreaName, deliveryCityName: order.deliveryCityName, status: order.status, customerStatus: order.customerStatus, preparationStarted: order.preparationStarted,
  version: order.version, total: order.total, deliveryFee: order.deliveryFee, returnKind: order.returnKind, suppliers: order.suppliers, createdAt: order.createdAt, updatedAt: order.updatedAt,
});

export const orderPage = (store: Store, { query }: MockContext) => {
  const statuses = query.getAll('status');
  const search = query.get('search')?.toLowerCase() ?? '';
  const list = store.orders
    .filter((o) => (statuses.length ? statuses.includes(o.status) : true))
    .filter((o) => o.orderNumber.toLowerCase().startsWith(search))
    .filter((o) => !query.get('customerId') || o.customerId === query.get('customerId'))
    .filter((o) => !query.get('supplierId') || o.suppliers.some((s) => s.supplierId === query.get('supplierId')))
    .filter((o) => !query.get('returnKind') || o.returnKind === query.get('returnKind'))
    .map(listItem);
  const sort = query.get('sort') ?? '-createdAt';
  const key = sort.replace('-', '') as keyof S['AdminOrderListItem'];
  list.sort((a, b) => (a[key] as string) .toString().localeCompare((b[key] as string).toString(), 'en', { numeric: true }) * (sort.startsWith('-') ? -1 : 1));
  return page(list, Number(query.get('page') ?? 1), Number(query.get('limit') ?? 20));
};
