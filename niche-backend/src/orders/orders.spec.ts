import { describe, expect, it } from 'vitest';
import { AppError } from '../shared/domain/app-error.js';
import { snapshotOf, type Order, type OrderItem } from './domain/order.js';
import { newId, planCorrection, planRefund, planStatusChange, planSupplierStatus, planSwitch, type Plan } from './domain/order-plans.js';
import { canMove, canMoveManually, customerStatus, nextCustomerRank, type OrderStatus } from './domain/order-status.js';

const now = new Date('2025-01-01T10:00:00Z');
const item = (id: string, supplierId: string, over: Partial<OrderItem> = {}): OrderItem => ({
  id,
  productId: `p-${id}`,
  variantId: `v-${id}`,
  name: { ar: 'س', en: 'x' },
  variantLabel: {},
  quantity: 2,
  originalPrice: 10_000,
  salePrice: 8_000,
  fulfillProductId: `p-${id}`,
  fulfillVariantId: `v-${id}`,
  supplierId,
  supplierCost: 5_000,
  stockHeld: true,
  stockReserved: true,
  switches: [],
  ...over,
});

function makeOrder(over: Partial<Order> = {}): Order {
  return {
    id: 'o1',
    orderNumber: 'ORD-000001',
    customerId: 'c1',
    status: 'NEW',
    customerRank: 0,
    preparationStarted: false,
    version: 0,
    items: [item('a', 's1'), item('b', 's2')],
    suppliers: [
      { supplierId: 's1', status: null },
      { supplierId: 's2', status: null },
    ],
    address: {} as Order['address'],
    source: 'cart',
    grossAmount: 40_000,
    discountAmount: 8_000,
    subtotal: 32_000,
    deliveryFee: 2_000,
    total: 34_000,
    notes: '',
    deliveryAttempts: [],
    refunds: [],
    returnKind: null,
    refundedReturnUsed: false,
    deliveredAt: null,
    timeline: [],
    createdAt: now,
    updatedAt: now,
    ...over,
  };
}

/** Applies a plan the way the workflow does, recording an undo entry. */
function apply(order: Order, plan: Plan): Order {
  const to = (plan.changes.status ?? order.status) as OrderStatus;
  const rank = plan.changes.customerRank ?? nextCustomerRank(order.customerRank, to);
  const entry = {
    id: newId(),
    at: now,
    actor: { type: 'admin' as const },
    kind: plan.kind,
    to,
    customerStatus: customerStatus(to, rank),
    corrects: plan.corrects,
    undo: plan.kind === 'CORRECTION' ? undefined : { before: snapshotOf(order), stock: plan.stock },
  };
  return { ...order, ...plan.changes, customerRank: rank, timeline: [...order.timeline, entry] };
}

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    return (error as AppError).code;
  }
  return undefined;
};

const assigned = () => makeOrder({ status: 'SUPPLIER_ASSIGNED', customerRank: 1, suppliers: [{ supplierId: 's1', status: 'ASSIGNED' }, { supplierId: 's2', status: 'ASSIGNED' }] });

describe('state machine', () => {
  it('rejects invalid transitions and allows the documented ones', () => {
    expect(canMove('NEW', 'CONFIRMED')).toBe(true);
    expect(canMove('NEW', 'DELIVERED')).toBe(false);
    expect(canMoveManually('CONFIRMED', 'SUPPLIER_ASSIGNED')).toBe(true);
    expect(canMoveManually('SUPPLIER_ASSIGNED', 'PREPARING')).toBe(false);
    expect(canMove('DELIVERY_FAILED', 'DELIVERY_ASSIGNED')).toBe(true);
    expect(canMove('DELIVERY_FAILED', 'RETURNED')).toBe(true);
    expect(canMove('REFUNDED', 'RETURNED')).toBe(true);
    expect(code(() => planStatusChange(makeOrder(), 'DELIVERED', {}, now, 'admin'))).toBe('ORDER_INVALID_TRANSITION');
  });
});

describe('per-supplier fulfillment', () => {
  it('advances the order only when every supplier reached the step', () => {
    let order = assigned();
    order = apply(order, planSupplierStatus(order, 's1', 'ACCEPTED'));
    expect(order.status).toBe('SUPPLIER_ASSIGNED');
    order = apply(order, planSupplierStatus(order, 's2', 'ACCEPTED'));
    expect(order.status).toBe('SUPPLIER_ACCEPTED');
  });

  it('blocks customer cancel once any supplier prepares', () => {
    let order = assigned();
    order = apply(order, planSupplierStatus(order, 's1', 'ACCEPTED'));
    order = apply(order, planSupplierStatus(order, 's1', 'PREPARING'));
    expect(order.preparationStarted).toBe(true);
    expect(code(() => planStatusChange(order, 'CANCELLED', {}, now, 'customer'))).toBe('ORDER_CANNOT_CANCEL');
  });

  it('lets the customer cancel before preparation', () => {
    expect(planStatusChange(assigned(), 'CANCELLED', {}, now, 'customer').changes.status).toBe('CANCELLED');
  });
});

describe('supplier switch', () => {
  const replacement = { itemId: 'a', productId: 'p-new', variantId: 'v-new', supplierId: 's3', supplierCost: 6_000 };

  it('works in SUPPLIER_ASSIGNED, keeps the status and the customer price, and moves stock', () => {
    const order = assigned();
    const plan = planSwitch(order, [replacement], 'admin', now);
    expect(plan.changes.status).toBe('SUPPLIER_ASSIGNED');
    const switched = plan.changes.items![0]!;
    expect(switched.salePrice).toBe(8_000);
    expect(switched.supplierCost).toBe(6_000);
    expect(plan.stock).toEqual([
      { productId: 'p-a', variantId: 'v-a', delta: 2, reservedDelta: -2, type: 'release', itemId: 'a' },
      { productId: 'p-new', variantId: 'v-new', delta: -2, reservedDelta: 2, type: 'reserve', itemId: 'a' },
    ]);
    expect(switched.stockReserved).toBe(true);
  });

  it('goes back to SUPPLIER_ASSIGNED from PREPARING, but the customer still cannot cancel', () => {
    const order = makeOrder({
      status: 'PREPARING',
      customerRank: 2,
      preparationStarted: true,
      suppliers: [{ supplierId: 's1', status: 'PREPARING' }, { supplierId: 's2', status: 'PREPARING' }],
    });
    const after = apply(order, planSwitch(order, [replacement], 'admin', now));
    expect(after.status).toBe('SUPPLIER_ASSIGNED');
    expect(after.suppliers.find((s) => s.supplierId === 's3')?.status).toBe('ASSIGNED');
    expect(after.suppliers.find((s) => s.supplierId === 's2')?.status).toBe('PREPARING');
    expect(code(() => planStatusChange(after, 'CANCELLED', {}, now, 'customer'))).toBe('ORDER_CANNOT_CANCEL');
  });

  it('does not put a declined supplier\'s item back in stock by default', () => {
    const order = assigned();
    order.suppliers[0]!.status = 'DECLINED';
    const plan = planSwitch(order, [replacement], 'admin', now);
    expect(plan.stock).toEqual([
      { productId: 'p-a', variantId: 'v-a', delta: 0, reservedDelta: -2, type: 'writeoff', itemId: 'a' },
      { productId: 'p-new', variantId: 'v-new', delta: -2, reservedDelta: 2, type: 'reserve', itemId: 'a' },
    ]);
    const forced = planSwitch(order, [{ ...replacement, restoreOldStock: true }], 'admin', now);
    expect(forced.stock.map((s) => s.type)).toEqual(['release', 'reserve']);
  });

  it('is refused once delivery has started', () => {
    expect(code(() => planSwitch(makeOrder({ status: 'SHIPPED' }), [replacement], 'admin', now))).toBe('ORDER_INVALID_TRANSITION');
  });
});

describe('stock restore on cancel and reject', () => {
  it('restores everything by default, nothing for declined items, and honours per-item overrides', () => {
    const order = assigned();
    order.suppliers[1]!.status = 'DECLINED';
    const plan = planStatusChange(order, 'CANCELLED', {}, now, 'admin');
    expect(plan.stock).toEqual([
      { productId: 'p-a', variantId: 'v-a', delta: 2, reservedDelta: -2, type: 'release', itemId: 'a' },
      { productId: 'p-b', variantId: 'v-b', delta: 0, reservedDelta: -2, type: 'writeoff', itemId: 'b' },
    ]);

    const off = planStatusChange(assigned(), 'REJECTED', { restockItems: { a: false } }, now, 'admin');
    expect(off.stock).toEqual([
      { productId: 'p-a', variantId: 'v-a', delta: 0, reservedDelta: -2, type: 'writeoff', itemId: 'a' },
      { productId: 'p-b', variantId: 'v-b', delta: 2, reservedDelta: -2, type: 'release', itemId: 'b' },
    ]);
    const on = planStatusChange(order, 'CANCELLED', { restockItems: { b: true } }, now, 'admin');
    expect(on.stock.map((s) => [s.type, s.delta])).toEqual([['release', 2], ['release', 2]]);
  });

  it('restores exactly once: items no longer held are skipped', () => {
    const order = assigned();
    order.items = order.items.map((i) => ({ ...i, stockHeld: false }));
    expect(planStatusChange(order, 'CANCELLED', {}, now, 'admin').stock).toEqual([]);
  });
});

describe('customer-facing status', () => {
  it('never moves backwards after a switch and sends nothing for the internal step back', () => {
    const order = makeOrder({ status: 'PREPARING', customerRank: 2, preparationStarted: true, suppliers: [{ supplierId: 's1', status: 'PREPARING' }, { supplierId: 's2', status: 'PREPARING' }] });
    const plan = planSwitch(order, [{ itemId: 'a', productId: 'p-new', variantId: 'v-new', supplierId: 's3', supplierCost: 1 }], 'admin', now);
    const to = plan.changes.status!;
    const rank = nextCustomerRank(order.customerRank, to);
    expect(customerStatus(order.status, order.customerRank)).toBe('PREPARING');
    expect(customerStatus(to, rank)).toBe('PREPARING');
  });

  it('shows side states as they are', () => {
    expect(customerStatus('CANCELLED', 2)).toBe('CANCELLED');
    expect(customerStatus('SHIPPED', 3)).toBe('ON_THE_WAY');
  });
});

describe('refunds, returns and corrections', () => {
  it('caps total refunds at the amount paid', () => {
    const delivered = makeOrder({ status: 'DELIVERED' });
    const first = apply(delivered, planRefund(delivered, { amount: 30_000 }, 'admin', now));
    expect(code(() => planRefund(first, { amount: 5_000 }, 'admin', now))).toBe('REFUND_EXCEEDS_PAID');
    expect(planRefund(first, { amount: 4_000 }, 'admin', now).changes.refunds).toHaveLength(2);
  });

  it('allows REFUNDED -> RETURNED once', () => {
    const refunded = makeOrder({ status: 'REFUNDED', deliveredAt: now });
    const returned = apply(refunded, planStatusChange(refunded, 'RETURNED', { restock: true }, now, 'admin'));
    expect(returned.refundedReturnUsed).toBe(true);
    expect(returned.returnKind).toBe('AFTER_DELIVERY');
    expect(canMove('RETURNED', 'RETURNED')).toBe(false);
    const again = { ...returned, status: 'REFUNDED' as const };
    expect(code(() => planStatusChange(again, 'RETURNED', {}, now, 'admin'))).toBe('ORDER_INVALID_TRANSITION');
  });

  it('separates returns after delivery from returns after a failed delivery', () => {
    const failed = makeOrder({ status: 'DELIVERY_FAILED' });
    expect(planStatusChange(failed, 'RETURNED', {}, now, 'admin').changes.returnKind).toBe('DELIVERY_FAILED');
    const delivered = makeOrder({ status: 'DELIVERED', deliveredAt: now });
    expect(planStatusChange(delivered, 'RETURNED', {}, now, 'admin').changes.returnKind).toBe('AFTER_DELIVERY');
  });

  it('keeps stock held when a return is not restocked, so a later restore stays possible', () => {
    const delivered = makeOrder({ status: 'DELIVERED', deliveredAt: now, items: [item('a', 's1', { stockReserved: false })] });
    const plan = planStatusChange(delivered, 'RETURNED', {}, now, 'admin');
    expect(plan.stock).toEqual([]);
    expect(plan.changes.items!.every((i) => i.stockHeld)).toBe(true);
  });

  it('adds up every delivery attempt and retries after a failure', () => {
    let order = makeOrder({ status: 'READY_FOR_PICKUP' });
    order = apply(order, planStatusChange(order, 'DELIVERY_ASSIGNED', { companyId: 'dc', cost: 1_500 }, now, 'admin'));
    order = apply(order, planStatusChange(order, 'SHIPPED', {}, now, 'admin'));
    order = apply(order, planStatusChange(order, 'ON_DELIVERY', { personName: 'A', personPhone: '1' }, now, 'admin'));
    order = apply(order, planStatusChange(order, 'DELIVERY_FAILED', {}, now, 'admin'));
    order = apply(order, planStatusChange(order, 'DELIVERY_ASSIGNED', { companyId: 'dc', cost: 1_200 }, now, 'admin'));
    expect(order.deliveryAttempts.map((a) => a.cost)).toEqual([1_500, 1_200]);
    expect(order.deliveryAttempts[0]!.outcome).toBe('FAILED');
  });

  it('corrects the last status with a reversal of stock and voids refunds and attempts', () => {
    const delivered = makeOrder({ status: 'DELIVERED', deliveredAt: now });
    const returned = apply(delivered, planStatusChange(delivered, 'RETURNED', { restock: true }, now, 'admin'));
    const fix = planCorrection(returned, 'wrong click', false);
    expect(fix.stock.every((s) => s.delta < 0)).toBe(true);
    expect(fix.changes.status).toBe('DELIVERED');
    expect(fix.corrects).toBe(returned.timeline.at(-1)!.id);

    const refunded = apply(delivered, planRefund(delivered, { amount: 1_000 }, 'admin', now));
    expect(planCorrection(refunded, 'oops', false).changes.refunds!.map((r) => r.voided)).toEqual([true]);
  });

  it('refuses to correct CANCELLED, REJECTED or an earlier correction', () => {
    const order = assigned();
    const cancelled = apply(order, planStatusChange(order, 'CANCELLED', {}, now, 'admin'));
    expect(code(() => planCorrection(cancelled, 'x', false))).toBe('CORRECTION_NOT_SAFE');
    const delivered = makeOrder({ status: 'DELIVERED', deliveredAt: now });
    const returned = apply(delivered, planStatusChange(delivered, 'RETURNED', {}, now, 'admin'));
    const corrected = apply(returned, planCorrection(returned, 'x', false));
    expect(code(() => planCorrection(corrected, 'y', false))).toBe('CORRECTION_NOT_SAFE');
  });
});

describe('reservations', () => {
  const sum = (stock: { delta: number; reservedDelta?: number }[]) => ({
    available: stock.reduce((n, s) => n + s.delta, 0),
    reserved: stock.reduce((n, s) => n + (s.reservedDelta ?? 0), 0),
  });

  it('delivery uses up the reservation and keeps the hold so a return can restock', () => {
    const order = makeOrder({ status: 'ON_DELIVERY', deliveryAttempts: [{ id: 'd', number: 1, companyId: 'c', cost: 0, outcome: 'PENDING', createdAt: now, voided: false }] });
    const plan = planStatusChange(order, 'DELIVERED', {}, now, 'admin');
    expect(plan.stock.map((s) => s.type)).toEqual(['consume', 'consume']);
    expect(sum(plan.stock)).toEqual({ available: 0, reserved: -4 });
    expect(plan.changes.items!.every((i) => i.stockHeld && !i.stockReserved)).toBe(true);
  });

  it('delivery failure keeps everything reserved', () => {
    const order = makeOrder({ status: 'ON_DELIVERY', deliveryAttempts: [{ id: 'd', number: 1, companyId: 'c', cost: 0, outcome: 'PENDING', createdAt: now, voided: false }] });
    const plan = planStatusChange(order, 'DELIVERY_FAILED', {}, now, 'admin');
    expect(plan.stock).toEqual([]);
    expect(plan.changes.items).toBeUndefined();
  });

  it('a return after a failed delivery gives the reservation back, or writes it off when not restocking', () => {
    const failed = makeOrder({ status: 'DELIVERY_FAILED' });
    expect(sum(planStatusChange(failed, 'RETURNED', { restock: true }, now, 'admin').stock)).toEqual({ available: 4, reserved: -4 });
    const off = planStatusChange(failed, 'RETURNED', {}, now, 'admin');
    expect(sum(off.stock)).toEqual({ available: 0, reserved: -4 });
    expect(off.stock.every((s) => s.type === 'writeoff')).toBe(true);
  });

  it('a return after delivery adds to available only when restock is chosen', () => {
    const delivered = makeOrder({ status: 'DELIVERED', deliveredAt: now, items: [item('a', 's1', { stockReserved: false }), item('b', 's2', { stockReserved: false })] });
    const plan = planStatusChange(delivered, 'RETURNED', { restock: true }, now, 'admin');
    expect(plan.stock.map((s) => [s.type, s.delta, s.reservedDelta])).toEqual([['restock', 2, 0], ['restock', 2, 0]]);
    expect(planStatusChange(delivered, 'RETURNED', {}, now, 'admin').stock).toEqual([]);
  });

  it('a correction inverts both the available and the reserved change', () => {
    const onDelivery = makeOrder({ status: 'ON_DELIVERY', deliveryAttempts: [{ id: 'd', number: 1, companyId: 'c', cost: 0, outcome: 'PENDING', createdAt: now, voided: false }] });
    const delivered = apply(onDelivery, planStatusChange(onDelivery, 'DELIVERED', {}, now, 'admin'));
    const back = planCorrection(delivered, 'oops', false);
    expect(sum(back.stock)).toEqual({ available: 0, reserved: 4 });
    expect(back.stock.every((s) => s.type === 'correction')).toBe(true);
    expect(back.changes.items!.every((i) => i.stockReserved)).toBe(true);

    const order = assigned();
    const switched = apply(order, planSwitch(order, [{ itemId: 'a', productId: 'p-new', variantId: 'v-new', supplierId: 's3', supplierCost: 1 }], 'admin', now));
    const undo = planCorrection(switched, 'oops', false);
    expect(undo.stock.map((s) => [s.variantId, s.delta, s.reservedDelta])).toEqual([['v-a', -2, 2], ['v-new', 2, -2]]);
  });

  it('orders created before reservations (no flag) keep the old behaviour: restock without touching reserved', () => {
    const legacy = makeOrder({ status: 'NEW', items: [item('a', 's1', { stockReserved: undefined })] });
    const plan = planStatusChange(legacy, 'CANCELLED', {}, now, 'admin');
    expect(plan.stock.map((s) => [s.type, s.delta, s.reservedDelta])).toEqual([['restock', 2, 0]]);
  });
});
