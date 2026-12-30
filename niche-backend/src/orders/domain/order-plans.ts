import { randomBytes } from 'node:crypto';
import type { StockMovementType } from '../../products/domain/stock-movement.js';
import { AppError } from '../../shared/domain/app-error.js';
import {
  activeRefundTotal,
  snapshotOf,
  type DeliveryAttempt,
  type Order,
  type OrderItem,
  type OrderSnapshot,
  type StockChange,
  type SupplierFulfillment,
  type TimelineKind,
} from './order.js';
import {
  canMoveManually,
  CUSTOMER_CANCELLABLE,
  FINAL_STATUSES,
  STATUS_BY_STEP,
  SUPPLIER_PHASE,
  SUPPLIER_STEP,
  type OrderStatus,
  type SupplierStatus,
} from './order-status.js';

export const newId = () => randomBytes(12).toString('hex');

/** What one action does to an order, before it is applied. Pure data so it is easy to test. */
export interface Plan {
  kind: TimelineKind;
  changes: Partial<OrderSnapshot>;
  stock: StockChange[];
  reason?: string;
  note?: string;
  corrects?: string;
  /** Correction only: send the customer a notification about the new status. */
  notifyCustomer?: boolean;
}

export interface StatusInput {
  reason?: string;
  /** Cancel/reject/return: per item, restore stock or not. Overrides the defaults. */
  restockItems?: Record<string, boolean>;
  /** Return: restore stock for every item that is still held (default false). */
  restock?: boolean;
  companyId?: string;
  cost?: number;
  trackingNumber?: string;
  personName?: string;
  personPhone?: string;
}

const invalid = (field?: string) =>
  new AppError('ORDER_INVALID_TRANSITION', field ? { details: [{ field, rule: 'transition' }] } : {});
const missing = (...fields: string[]) =>
  new AppError('ORDER_REQUIREMENT_MISSING', { details: fields.map((field) => ({ field, rule: 'required' })) });

const supplierStatusOf = (order: Pick<Order, 'suppliers'>, supplierId: string) =>
  order.suppliers.find((s) => s.supplierId === supplierId)?.status ?? null;

export const currentAttempt = (order: Pick<Order, 'deliveryAttempts'>): DeliveryAttempt | undefined =>
  [...order.deliveryAttempts].reverse().find((a) => !a.voided);

const stockChange = (item: OrderItem, type: StockMovementType, delta: number, reservedDelta: number): StockChange => ({
  productId: item.fulfillProductId,
  variantId: item.fulfillVariantId,
  delta,
  reservedDelta,
  type,
  itemId: item.id,
});

/**
 * Ends the hold on items. `restore` decides per item whether the units go back to available; when it says
 * no, a reserved item is written off (reserved drops, available stays) and, for `closeUnrestored`
 * (final states), the hold is forgotten. A delivered item has no reservation left, so only a restore
 * does anything for it.
 */
function release(
  items: OrderItem[],
  restore: (item: OrderItem) => boolean,
  closeUnrestored: boolean,
): { items: OrderItem[]; stock: StockChange[] } {
  const stock: StockChange[] = [];
  const next = items.map((item) => {
    if (!item.stockHeld) return item;
    const reserved = item.stockReserved === true;
    if (restore(item)) {
      stock.push(stockChange(item, reserved ? 'release' : 'restock', item.quantity, reserved ? -item.quantity : 0));
      return { ...item, stockHeld: false, stockReserved: false };
    }
    if (reserved) stock.push(stockChange(item, 'writeoff', 0, -item.quantity));
    return { ...item, stockHeld: closeUnrestored ? false : item.stockHeld, stockReserved: false };
  });
  return { items: next, stock };
}

export function planStatusChange(order: Order, to: OrderStatus, input: StatusInput, now: Date, actor: 'admin' | 'customer'): Plan {
  if (actor === 'customer') {
    if (to !== 'CANCELLED' || !CUSTOMER_CANCELLABLE.includes(order.status) || order.preparationStarted) {
      throw new AppError('ORDER_CANNOT_CANCEL');
    }
  } else if (!canMoveManually(order.status, to)) {
    throw invalid('status');
  }
  const base = { kind: 'STATUS' as const, reason: input.reason, stock: [] as StockChange[] };
  const from = order.status;

  switch (to) {
    case 'CONFIRMED':
      return { ...base, changes: { status: to } };
    case 'SUPPLIER_ASSIGNED':
      return { ...base, changes: { status: to, suppliers: order.suppliers.map((s) => ({ ...s, status: 'ASSIGNED' as const })) } };
    case 'REJECTED':
    case 'CANCELLED': {
      const declined = (item: OrderItem) => supplierStatusOf(order, item.supplierId) === 'DECLINED';
      const { items, stock } = release(order.items, (item) => input.restockItems?.[item.id] ?? !declined(item), true);
      return { ...base, stock, changes: { status: to, items } };
    }
    case 'DELIVERY_ASSIGNED': {
      if (!input.companyId) throw missing('companyId');
      const attempt: DeliveryAttempt = {
        id: newId(),
        number: order.deliveryAttempts.filter((a) => !a.voided).length + 1,
        companyId: input.companyId,
        cost: input.cost ?? 0,
        trackingNumber: input.trackingNumber,
        personName: input.personName,
        personPhone: input.personPhone,
        outcome: 'PENDING',
        createdAt: now,
        voided: false,
      };
      return { ...base, changes: { status: to, deliveryAttempts: [...order.deliveryAttempts, attempt] } };
    }
    case 'SHIPPED':
      return { ...base, changes: { status: to } };
    case 'ON_DELIVERY': {
      const attempt = currentAttempt(order)!;
      const personName = input.personName ?? attempt.personName;
      const personPhone = input.personPhone ?? attempt.personPhone;
      if (!personName || !personPhone) throw missing(...(personName ? [] : ['personName']), ...(personPhone ? [] : ['personPhone']));
      return { ...base, changes: { status: to, deliveryAttempts: updateAttempt(order, { personName, personPhone }) } };
    }
    case 'DELIVERED': {
      // Delivery uses up the reservation; the item stays "held" so a later return can still restock it.
      const stock = order.items.filter((i) => i.stockReserved === true).map((i) => stockChange(i, 'consume', 0, -i.quantity));
      const items = order.items.map((i) => (i.stockReserved === true ? { ...i, stockReserved: false } : i));
      return {
        ...base,
        stock,
        changes: { status: to, items, deliveredAt: now, deliveryAttempts: updateAttempt(order, { outcome: 'DELIVERED', endedAt: now }) },
      };
    }
    case 'DELIVERY_FAILED':
      return {
        ...base,
        changes: {
          status: to,
          deliveryAttempts: updateAttempt(order, { outcome: 'FAILED', endedAt: now, ...(input.cost === undefined ? {} : { cost: input.cost }) }),
        },
      };
    case 'RETURNED': {
      if (from === 'REFUNDED' && order.refundedReturnUsed) throw invalid('status');
      const { items, stock } = release(order.items, (item) => input.restockItems?.[item.id] ?? input.restock ?? false, false);
      const returnKind = order.returnKind ?? (from === 'DELIVERY_FAILED' ? 'DELIVERY_FAILED' : order.deliveredAt ? 'AFTER_DELIVERY' : 'DELIVERY_FAILED');
      return { ...base, stock, changes: { status: to, items, returnKind, refundedReturnUsed: from === 'REFUNDED' ? true : order.refundedReturnUsed } };
    }
    case 'REFUNDED':
      return { ...base, changes: { status: to } };
    default:
      throw invalid('status');
  }
}

/** Replaces the fields on the newest delivery attempt. */
function updateAttempt(order: Order, patch: Partial<DeliveryAttempt>): DeliveryAttempt[] {
  const current = currentAttempt(order);
  return order.deliveryAttempts.map((a) => (a === current ? { ...a, ...patch } : a));
}

export function planShipmentUpdate(
  order: Order,
  patch: Pick<StatusInput, 'cost' | 'trackingNumber' | 'personName' | 'personPhone'>,
): Plan {
  if (!currentAttempt(order) || !['DELIVERY_ASSIGNED', 'SHIPPED', 'ON_DELIVERY', 'DELIVERY_FAILED', 'DELIVERED'].includes(order.status)) {
    throw invalid('status');
  }
  const changes = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as Partial<DeliveryAttempt>;
  return { kind: 'SHIPMENT', stock: [], changes: { deliveryAttempts: updateAttempt(order, changes) } };
}

const STEP_OF: Record<OrderStatus, number> = Object.fromEntries(STATUS_BY_STEP.map((s, i) => [s, i])) as Record<OrderStatus, number>;

/** Updates one supplier's fulfillment; the order follows once every supplier has reached the step. */
export function planSupplierStatus(order: Order, supplierId: string, status: SupplierStatus): Plan {
  if (!SUPPLIER_PHASE.includes(order.status)) throw invalid('status');
  const current = order.suppliers.find((s) => s.supplierId === supplierId);
  if (!current || current.status === null) throw new AppError('RESOURCE_NOT_FOUND');
  const allowed =
    status === 'DECLINED'
      ? current.status !== 'DECLINED'
      : current.status !== 'DECLINED' && SUPPLIER_STEP[status] === SUPPLIER_STEP[current.status] + 1;
  if (!allowed) throw invalid('supplierStatus');

  const suppliers: SupplierFulfillment[] = order.suppliers.map((s) => (s.supplierId === supplierId ? { ...s, status } : s));
  const started = suppliers.some((s) => s.status === 'PREPARING' || s.status === 'READY');
  let next = order.status;
  if (!suppliers.some((s) => s.status === 'DECLINED')) {
    const lowest = Math.min(...suppliers.map((s) => SUPPLIER_STEP[s.status as Exclude<SupplierStatus, 'DECLINED'>]));
    const target = STATUS_BY_STEP[lowest]!;
    if (STEP_OF[target] > STEP_OF[order.status]) next = target;
  }
  return { kind: 'SUPPLIER', stock: [], changes: { status: next, suppliers, preparationStarted: order.preparationStarted || started } };
}

export interface Replacement {
  itemId: string;
  productId: string;
  variantId: string;
  supplierId: string;
  supplierCost: number;
  restoreOldStock?: boolean;
}

/** Moves items to another product/supplier without touching what the customer sees or pays. */
export function planSwitch(order: Order, replacements: Replacement[], adminId: string, now: Date, reason?: string): Plan {
  if (!SUPPLIER_PHASE.includes(order.status)) throw invalid('status');
  if (replacements.length === 0) throw missing('items');
  const stock: StockChange[] = [];
  const touched = new Set<string>();
  const items = order.items.map((item) => {
    const replacement = replacements.find((r) => r.itemId === item.id);
    if (!replacement) return item;
    if (!item.stockHeld) throw invalid('items');
    const oldDeclined = supplierStatusOf(order, item.supplierId) === 'DECLINED';
    const reserved = item.stockReserved === true;
    if (replacement.restoreOldStock ?? !oldDeclined) {
      stock.push(stockChange(item, reserved ? 'release' : 'restock', item.quantity, reserved ? -item.quantity : 0));
    } else if (reserved) {
      stock.push(stockChange(item, 'writeoff', 0, -item.quantity));
    }
    stock.push({ productId: replacement.productId, variantId: replacement.variantId, delta: -item.quantity, reservedDelta: item.quantity, type: 'reserve', itemId: item.id });
    touched.add(replacement.supplierId);
    return {
      ...item,
      stockReserved: true,
      fulfillProductId: replacement.productId,
      fulfillVariantId: replacement.variantId,
      supplierId: replacement.supplierId,
      supplierCost: replacement.supplierCost,
      switches: [
        ...item.switches,
        {
          at: now,
          adminId,
          fromProductId: item.fulfillProductId,
          fromVariantId: item.fulfillVariantId,
          fromSupplierId: item.supplierId,
          fromSupplierCost: item.supplierCost,
          reason,
        },
      ],
    };
  });
  if (replacements.some((r) => !order.items.some((i) => i.id === r.itemId))) throw missing('items');

  const inUse = [...new Set(items.map((i) => i.supplierId))];
  const suppliers: SupplierFulfillment[] = inUse.map((supplierId) => {
    const existing = order.suppliers.find((s) => s.supplierId === supplierId);
    return { supplierId, status: touched.has(supplierId) || !existing ? 'ASSIGNED' : existing.status };
  });
  return { kind: 'SWITCH', stock, reason, changes: { status: 'SUPPLIER_ASSIGNED', items, suppliers } };
}

export function planRefund(
  order: Order,
  input: { amount: number; supplierRefund?: number; supplierId?: string; note?: string },
  adminId: string,
  now: Date,
): Plan {
  if (!['DELIVERED', 'RETURNED', 'REFUNDED'].includes(order.status)) throw invalid('status');
  if (activeRefundTotal(order) + input.amount > order.total) throw new AppError('REFUND_EXCEEDS_PAID');
  const refund = { id: newId(), amount: input.amount, supplierRefund: input.supplierRefund ?? 0, supplierId: input.supplierId, note: input.note, at: now, adminId, voided: false };
  return { kind: 'REFUND', stock: [], note: input.note, changes: { refunds: [...order.refunds, refund] } };
}

/** Undoes the latest real change by restoring the snapshot taken before it. Nothing is deleted. */
export function planCorrection(order: Order, reason: string, notifyCustomer: boolean): Plan {
  const last = order.timeline[order.timeline.length - 1];
  if (FINAL_STATUSES.includes(order.status) || !last || last.kind === 'CORRECTION' || !last.undo) {
    throw new AppError('CORRECTION_NOT_SAFE');
  }
  const { before, stock } = last.undo;
  const keep = <T extends { id: string; voided: boolean }>(restored: T[], current: T[]): T[] => {
    const known = new Set(restored.map((r) => r.id));
    return [...restored, ...current.filter((c) => !known.has(c.id)).map((c) => ({ ...c, voided: true }))];
  };
  const restored = structuredClone(before);
  return {
    kind: 'CORRECTION',
    reason,
    corrects: last.id,
    notifyCustomer,
    stock: stock.map((s) => ({ ...s, delta: s.delta === 0 ? 0 : -s.delta, reservedDelta: (s.reservedDelta ?? 0) === 0 ? 0 : -(s.reservedDelta ?? 0), type: 'correction' as const })),
    changes: {
      ...restored,
      deliveryAttempts: keep(restored.deliveryAttempts, order.deliveryAttempts),
      refunds: keep(restored.refunds, order.refunds),
    },
  };
}

export { snapshotOf };
