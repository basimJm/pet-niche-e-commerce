import type { MediaService } from '../../media/application/media.service.js';
import { activeRefundTotal, deliveryCostTotal, type Order } from '../domain/order.js';
import { currentAttempt } from '../domain/order-plans.js';
import { customerStatus } from '../domain/order-status.js';

type Views = Awaited<ReturnType<MediaService['views']>>;

export const orderImageIds = (orders: Order[]) => orders.flatMap((o) => o.items.map((i) => i.imageId).filter((id): id is string => Boolean(id)));

/** Optional address fields are null (not omitted), the same shape as the address endpoints. */
const orderAddress = (a: Order['address']) => ({ ...a, building: a.building ?? null, apartment: a.apartment ?? null, deliveryNotes: a.deliveryNotes ?? null });

/**
 * The customer's picture of an order. Fields are listed explicitly so supplier data, costs, internal
 * notes, fulfillment and who-did-what can never leak.
 */
export function customerOrderView(order: Order, views: Views, detail: boolean) {
  const shown = customerStatus(order.status, order.customerRank);
  const attempt = currentAttempt(order);
  const base = {
    id: order.id,
    orderNumber: order.orderNumber,
    status: shown,
    createdAt: order.createdAt,
    itemCount: order.items.reduce((sum, i) => sum + i.quantity, 0),
    total: order.total,
    canCancel: ['NEW', 'CONFIRMED', 'SUPPLIER_ASSIGNED', 'SUPPLIER_ACCEPTED'].includes(order.status) && !order.preparationStarted,
  };
  if (!detail) return base;
  const refunded = activeRefundTotal(order);
  return {
    ...base,
    items: order.items.map((i) => ({
      id: i.id,
      productId: i.productId,
      variantId: i.variantId,
      name: i.name,
      variant: i.variantLabel ?? {},
      image: views.get(i.imageId ?? '') ?? null,
      quantity: i.quantity,
      unitPrice: i.originalPrice,
      salePrice: i.salePrice,
      lineTotal: i.salePrice * i.quantity,
    })),
    address: orderAddress(order.address),
    subtotal: order.subtotal,
    discountAmount: order.discountAmount,
    deliveryFee: order.deliveryFee,
    refundedAmount: refunded,
    trackingNumber: attempt?.trackingNumber ?? null,
    deliveryPerson: order.status === 'ON_DELIVERY' && attempt ? { name: attempt.personName ?? null, phone: attempt.personPhone ?? null } : null,
    timeline: customerTimeline(order),
  };
}

function customerTimeline(order: Order) {
  const corrected = new Set(order.timeline.map((e) => e.corrects).filter(Boolean));
  const rows: { status: string; at: Date }[] = [];
  for (const entry of order.timeline) {
    if (entry.kind === 'CORRECTION' || corrected.has(entry.id)) continue;
    if (rows.at(-1)?.status === entry.customerStatus) continue;
    rows.push({ status: entry.customerStatus, at: entry.at });
  }
  return rows;
}

export function adminOrderView(order: Order, views: Views, detail: boolean, customer: { name: string; phone: string } | null = null) {
  const base = {
    id: order.id,
    orderNumber: order.orderNumber,
    customerId: order.customerId,
    customerName: customer?.name ?? null,
    customerPhone: customer?.phone ?? null,
    deliveryAreaName: order.address?.areaName ?? null,
    deliveryCityName: order.address?.cityName ?? null,
    status: order.status,
    customerStatus: customerStatus(order.status, order.customerRank),
    preparationStarted: order.preparationStarted,
    version: order.version,
    total: order.total,
    deliveryFee: order.deliveryFee,
    returnKind: order.returnKind,
    suppliers: order.suppliers,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
  if (!detail) return base;
  return {
    ...base,
    source: order.source,
    items: order.items.map((i) => ({ ...i, stockReserved: i.stockReserved === true, image: views.get(i.imageId ?? '') ?? null })),
    address: orderAddress(order.address),
    grossAmount: order.grossAmount,
    discountAmount: order.discountAmount,
    subtotal: order.subtotal,
    notes: order.notes,
    deliveryAttempts: order.deliveryAttempts,
    deliveryCostTotal: deliveryCostTotal(order),
    refunds: order.refunds,
    refundedAmount: activeRefundTotal(order),
    refundedReturnUsed: order.refundedReturnUsed,
    deliveredAt: order.deliveredAt,
    timeline: order.timeline.map(({ undo: _undo, ...entry }) => entry),
  };
}
