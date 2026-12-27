import { describe, expect, it } from 'vitest';
import { CARD_GROUPS } from '../dashboard/dashboard.service.js';
import type { Order, OrderItem } from '../orders/domain/order.js';
import { ORDER_STATUSES } from '../orders/domain/order-status.js';
import type { AppConfig } from '../shared/config/app-config.module.js';
import { bucketKey, bucketKeys, dayRange, localDate, zonedDayStart } from '../shared/domain/report-time.js';
import type { OrderRepository } from '../orders/application/order.repository.js';
import { FinanceLedger, type DeliverySettlement, type SupplierPayment } from './application/finance.repository.js';
import { FinanceService } from './application/finance.service.js';
import { deliveredShipments, failedAttemptCharges, financeEvents, supplierAmountDue } from './domain/order-financials.js';

const at = (iso: string) => new Date(iso);
const item = (over: Partial<OrderItem> = {}): OrderItem => ({
  id: 'i1',
  productId: 'p1',
  variantId: 'v1',
  name: { ar: 'س', en: 'x' },
  variantLabel: {},
  quantity: 1,
  originalPrice: 40_000,
  salePrice: 40_000,
  fulfillProductId: 'p1',
  fulfillVariantId: 'v1',
  supplierId: 's1',
  supplierCost: 20_000,
  stockHeld: true,
  switches: [],
  ...over,
});

const attempt = (over: Partial<Order['deliveryAttempts'][number]> = {}): Order['deliveryAttempts'][number] => ({
  id: 'a1',
  number: 1,
  companyId: 'dc1',
  cost: 4_000,
  outcome: 'DELIVERED',
  createdAt: at('2026-01-10T08:00:00Z'),
  endedAt: at('2026-01-10T12:00:00Z'),
  voided: false,
  ...over,
});

function order(over: Partial<Order> = {}): Order {
  return {
    id: 'o1',
    orderNumber: 'ORD-000001',
    customerId: 'c1',
    status: 'DELIVERED',
    customerRank: 0,
    preparationStarted: true,
    version: 0,
    items: [item()],
    suppliers: [{ supplierId: 's1', status: 'READY' }],
    address: {} as Order['address'],
    source: 'cart',
    grossAmount: 40_000,
    discountAmount: 0,
    subtotal: 40_000,
    deliveryFee: 4_000,
    total: 44_000,
    notes: '',
    deliveryAttempts: [attempt()],
    refunds: [],
    returnKind: null,
    refundedReturnUsed: false,
    deliveredAt: at('2026-01-10T12:00:00Z'),
    timeline: [],
    createdAt: at('2026-01-09T08:00:00Z'),
    updatedAt: at('2026-01-10T12:00:00Z'),
    ...over,
  };
}

describe('financeEvents', () => {
  it('matches the business example: price 40, cost 20, fee 4 -> profit 20', () => {
    const [event] = financeEvents(order());
    expect(event).toMatchObject({ kind: 'DELIVERED', netSales: 40_000, supplierCost: 20_000, shippingRevenue: 4_000, deliveryCost: 4_000, profit: 20_000 });
  });

  it('applies discounts to net sales and keeps gross separate', () => {
    const [event] = financeEvents(
      order({ items: [item({ originalPrice: 50_000, salePrice: 40_000 })], grossAmount: 50_000, discountAmount: 10_000, subtotal: 40_000 }),
    );
    expect(event).toMatchObject({ gross: 50_000, discounts: 10_000, netSales: 40_000, profit: 20_000 });
  });

  it('counts a delivered order that was returned and subtracts refunds, adding supplier refunds back', () => {
    const [event] = financeEvents(
      order({
        status: 'REFUNDED',
        returnKind: 'AFTER_DELIVERY',
        refunds: [
          { id: 'r1', amount: 40_000, supplierRefund: 15_000, supplierId: 's1', at: at('2026-01-12T00:00:00Z'), adminId: 'a', voided: false },
          { id: 'r2', amount: 5_000, supplierRefund: 0, at: at('2026-01-12T00:00:00Z'), adminId: 'a', voided: true },
        ],
      }),
    );
    // 40 - 40 refund - 20 cost + 15 supplier refund + (4 - 4)
    expect(event).toMatchObject({ refunds: 40_000, supplierRefunds: 15_000, profit: -5_000 });
  });

  it('sums the cost of every attempt of a delivered order and ignores voided ones', () => {
    const [event] = financeEvents(
      order({
        deliveryAttempts: [
          attempt({ id: 'a0', number: 1, outcome: 'FAILED', cost: 3_000 }),
          attempt({ id: 'a1', number: 2, cost: 4_000 }),
          attempt({ id: 'a2', number: 3, cost: 9_000, voided: true }),
        ],
      }),
    );
    expect(event).toMatchObject({ deliveryCost: 7_000, profit: 40_000 - 20_000 + (4_000 - 7_000) });
  });

  it('turns each failed attempt of a never-delivered order into a loss, even if it was cancelled later', () => {
    const events = financeEvents(
      order({
        status: 'CANCELLED',
        deliveredAt: null,
        deliveryAttempts: [attempt({ id: 'a1', outcome: 'FAILED', cost: 3_000 }), attempt({ id: 'a2', outcome: 'FAILED', cost: 2_500, endedAt: at('2026-01-11T12:00:00Z') })],
      }),
    );
    expect(events.map((e) => [e.kind, e.failedDeliveryLoss, e.profit, e.netSales])).toEqual([
      ['FAILED_ATTEMPT', 3_000, -3_000, 0],
      ['FAILED_ATTEMPT', 2_500, -2_500, 0],
    ]);
  });

  it('counts nothing for an order that never delivered and never tried', () => {
    expect(financeEvents(order({ status: 'CANCELLED', deliveredAt: null, deliveryAttempts: [] }))).toEqual([]);
  });
});

describe('settlement amounts', () => {
  it('owes the supplier its cost minus what it already gave back', () => {
    const o = order({
      items: [item({ quantity: 2 }), item({ id: 'i2', supplierId: 's2', supplierCost: 1_000 })],
      refunds: [{ id: 'r', amount: 0, supplierRefund: 5_000, supplierId: 's1', at: at('2026-01-12T00:00:00Z'), adminId: 'a', voided: false }],
    });
    expect(supplierAmountDue(o, 's1')).toBe(35_000);
    expect(supplierAmountDue(o, 's2')).toBe(1_000);
    expect(supplierAmountDue({ ...o, deliveredAt: null }, 's1')).toBe(0);
  });

  it('expects the company to hand over what the customer paid minus its own cost', () => {
    expect(deliveredShipments(order())).toMatchObject([{ attemptId: 'a1', expected: 40_000 }]);
    expect(deliveredShipments(order({ deliveryAttempts: [attempt({ outcome: 'FAILED' })] }))).toEqual([]);
  });
});

class MemoryLedger extends FinanceLedger {
  payments: SupplierPayment[] = [];
  settlements: DeliverySettlement[] = [];
  listPayments(filter: { orderIds?: string[]; supplierId?: string; from?: Date; to?: Date }) {
    return Promise.resolve(
      this.payments.filter(
        (p) => (!filter.orderIds || filter.orderIds.includes(p.orderId)) && (!filter.supplierId || p.supplierId === filter.supplierId) && (!filter.from || p.paidAt >= filter.from) && (!filter.to || p.paidAt < filter.to),
      ),
    );
  }
  addPayment(p: SupplierPayment) {
    if (this.payments.some((x) => x.orderId === p.orderId && x.supplierId === p.supplierId)) return Promise.resolve(false);
    this.payments.push(p);
    return Promise.resolve(true);
  }
  removePayment(orderId: string, supplierId: string) {
    const before = this.payments.length;
    this.payments = this.payments.filter((p) => !(p.orderId === orderId && p.supplierId === supplierId));
    return Promise.resolve(this.payments.length < before);
  }
  listSettlements(filter: { orderIds?: string[]; companyId?: string; from?: Date; to?: Date }) {
    return Promise.resolve(
      this.settlements.filter(
        (s) => (!filter.orderIds || filter.orderIds.includes(s.orderId)) && (!filter.companyId || s.companyId === filter.companyId) && (!filter.from || s.receivedAt >= filter.from) && (!filter.to || s.receivedAt < filter.to),
      ),
    );
  }
  addSettlement(s: DeliverySettlement) {
    if (this.settlements.some((x) => x.orderId === s.orderId && x.attemptId === s.attemptId)) return Promise.resolve(false);
    this.settlements.push(s);
    return Promise.resolve(true);
  }
  removeSettlement(orderId: string, attemptId: string) {
    const before = this.settlements.length;
    this.settlements = this.settlements.filter((s) => !(s.orderId === orderId && s.attemptId === attemptId));
    return Promise.resolve(this.settlements.length < before);
  }
}

function service(orders: Order[]) {
  const repo = {
    findForFinance: ({ from, to }: { from: Date; to: Date }) =>
      Promise.resolve(orders.filter((o) => (o.deliveredAt && o.deliveredAt >= from && o.deliveredAt < to) || (!o.deliveredAt && o.deliveryAttempts.some((a) => a.outcome === 'FAILED' && a.endedAt && a.endedAt >= from && a.endedAt < to)))),
    findWithShipments: () => Promise.resolve(orders.filter((o) => o.deliveredAt || o.deliveryAttempts.some((a) => a.outcome === 'FAILED'))),
    findDelivered: () => Promise.resolve(orders.filter((o) => o.deliveredAt)),
    findByIdOrNumber: (ref: string) => Promise.resolve(orders.find((o) => o.id === ref || o.orderNumber === ref) ?? null),
  } as unknown as OrderRepository;
  const config = { get: (key: string) => (key === 'REPORT_TIMEZONE' ? 'Asia/Amman' : undefined) } as unknown as AppConfig;
  const ledger = new MemoryLedger();
  return { finance: new FinanceService(repo, ledger, config), ledger };
}

const page = { page: 1, limit: 50, skip: 0 };
const january = dayRange('2026-01-01', '2026-01-31', 'Asia/Amman');

describe('FinanceService', () => {
  it('reports totals, separates the two kinds of returns and buckets by local day', async () => {
    const delivered = order();
    const returnedAfter = order({
      id: 'o2',
      orderNumber: 'ORD-000002',
      status: 'RETURNED',
      returnKind: 'AFTER_DELIVERY',
      refunds: [{ id: 'r', amount: 44_000, supplierRefund: 0, at: at('2026-01-12T00:00:00Z'), adminId: 'a', voided: false }],
      // 21:30 UTC is already the next local day in Amman (UTC+3)
      deliveredAt: at('2026-01-10T21:30:00Z'),
      deliveryAttempts: [attempt({ id: 'b1', endedAt: at('2026-01-10T21:30:00Z') })],
    });
    const failedReturn = order({
      id: 'o3',
      orderNumber: 'ORD-000003',
      status: 'RETURNED',
      returnKind: 'DELIVERY_FAILED',
      deliveredAt: null,
      deliveryAttempts: [attempt({ id: 'c1', outcome: 'FAILED', cost: 3_000, endedAt: at('2026-01-15T09:00:00Z') })],
    });
    const { finance } = service([delivered, returnedAfter, failedReturn]);
    const report = await finance.report(january, 'day');

    expect(report.deliveredOrders).toBe(2);
    expect(report.totals).toMatchObject({ netSales: 80_000, refunds: 44_000, failedDeliveryLoss: 3_000 });
    // order 1: 20_000; order 2: 40 - 44 - 20 + 0 = -24_000; failed: -3_000
    expect(report.totals.profit).toBe(20_000 - 24_000 - 3_000);
    expect(report.returns).toEqual({
      afterDelivery: { orders: 1, refunded: 44_000 },
      deliveryFailed: { orders: 1, deliveryLoss: 3_000 },
    });
    // every day of the range is present; days without activity are zero
    expect(report.series).toHaveLength(31);
    expect(report.series.map((s) => s.date)[0]).toBe('2026-01-01');
    const byDay = new Map(report.series.map((s) => [s.date, s]));
    expect([byDay.get('2026-01-10')?.deliveredOrders, byDay.get('2026-01-11')?.deliveredOrders, byDay.get('2026-01-15')?.deliveredOrders]).toEqual([1, 1, 0]);
    expect(byDay.get('2026-01-15')?.profit).toBe(-3_000);
    expect(byDay.get('2026-01-05')).toMatchObject({ deliveredOrders: 0, netSales: 0, profit: 0, failedDeliveryLoss: 0 });
  });

  it('only counts events inside the range', async () => {
    const { finance } = service([order()]);
    const report = await finance.report(dayRange('2026-02-01', '2026-02-28', 'Asia/Amman'), 'month');
    expect(report.totals.netSales).toBe(0);
    expect(report.series).toHaveLength(1);
    expect(report.series[0]).toMatchObject({ date: '2026-02-01', deliveredOrders: 0, profit: 0 });
  });

  it('tracks supplier payments per (order, supplier): pending until recorded, recorded once, undoable', async () => {
    const o = order({ items: [item(), item({ id: 'i2', supplierId: 's2', supplierCost: 1_000 })] });
    const { finance } = service([o]);

    let list = await finance.listSupplierPayables({}, page);
    expect(list.items.map((r) => [r.supplierId, r.amountDue, r.status])).toEqual([
      ['s1', 20_000, 'PENDING'],
      ['s2', 1_000, 'PENDING'],
    ]);
    expect(list.pending).toEqual({ count: 2, amount: 21_000 });

    const paid = await finance.markSupplierPaid('ORD-000001', 's1', 'admin1', { reference: 'CLIQ-1' });
    expect(paid).toMatchObject({ status: 'SETTLED', paidAmount: 20_000, reference: 'CLIQ-1' });
    await expect(finance.markSupplierPaid(o.id, 's1', 'admin1', {})).rejects.toMatchObject({ code: 'FINANCE_ALREADY_SETTLED' });

    list = await finance.listSupplierPayables({ status: 'PENDING' }, page);
    expect(list.items.map((r) => r.supplierId)).toEqual(['s2']);

    expect(await finance.undoSupplierPayment(o.id, 's1')).toMatchObject({ status: 'PENDING' });
    await expect(finance.undoSupplierPayment(o.id, 's1')).rejects.toMatchObject({ code: 'RESOURCE_NOT_FOUND' });
  });

  it('refuses to settle an order that was never delivered or a supplier that is not on it', async () => {
    const { finance } = service([order({ status: 'ON_DELIVERY', deliveredAt: null })]);
    await expect(finance.markSupplierPaid('o1', 's1', 'a', {})).rejects.toMatchObject({ code: 'FINANCE_NOT_SETTLEABLE' });
    await expect(finance.markSupplierPaid('o1', 'nope', 'a', {})).rejects.toMatchObject({ code: 'RESOURCE_NOT_FOUND' });
  });

  it('tracks delivery settlements per shipment and owes the company the cost of failed attempts', async () => {
    const o = order({ deliveryAttempts: [attempt({ id: 'a0', outcome: 'FAILED', cost: 3_000 }), attempt({ id: 'a1', cost: 4_000 })] });
    const { finance } = service([o]);

    const list = await finance.listShipmentSettlements({ companyId: 'dc1' }, page);
    expect(list.items.map((r) => [r.attemptId, r.direction, r.expected, r.status]).sort((a, b) => String(a[0]).localeCompare(String(b[0])))).toEqual([
      ['a0', 'PAY', 3_000, 'PENDING'],
      ['a1', 'RECEIVE', 40_000, 'PENDING'],
    ]);
    expect(list.pending).toEqual({ count: 1, amount: 40_000, payableCount: 1, payable: 3_000, net: 37_000 });
    expect(await finance.companyBalance('dc1')).toEqual(list.pending);

    await expect(finance.markShipmentReceived(o.id, 'zzz', 'admin', {})).rejects.toMatchObject({ code: 'FINANCE_NOT_SETTLEABLE' });
    const received = await finance.markShipmentReceived(o.id, 'a1', 'admin', { amount: 39_000, note: 'short by 1' });
    expect(received).toMatchObject({ status: 'SETTLED', receivedAmount: 39_000, direction: 'RECEIVE' });
    await expect(finance.markShipmentReceived(o.id, 'a1', 'admin', {})).rejects.toMatchObject({ code: 'FINANCE_ALREADY_SETTLED' });
    expect((await finance.openBalances()).deliverySettlements).toEqual({ count: 0, amount: 0, payableCount: 1, payable: 3_000, net: -3_000 });
  });

  it('nets failed-attempt charges against delivered shipments in one settlement without touching profit', async () => {
    const delivered = order({ deliveryAttempts: [attempt({ id: 'a0', outcome: 'FAILED', cost: 3_000 }), attempt({ id: 'a1', cost: 4_000 })] });
    const neverDelivered = order({ id: 'o2', orderNumber: 'ORD-000002', status: 'CANCELLED', deliveredAt: null, deliveryAttempts: [attempt({ id: 'b1', outcome: 'FAILED', cost: 2_000, endedAt: at('2026-01-12T09:00:00Z') })] });
    const { finance, ledger } = service([delivered, neverDelivered]);
    const profit = async () => (await finance.report(january, 'month')).totals.profit;
    const before = await profit();
    // delivered order: 40 - 20 + (4 - (3 + 4)) = 17; cancelled order: -2
    expect(before).toBe(17_000 - 2_000);

    const net = await finance.netCompany('dc1', 'admin', { note: 'January' }, at('2026-01-20T10:00:00Z'));
    expect(net).toMatchObject({ shipments: 1, failedAttempts: 2, received: 40_000, paid: 5_000, net: 35_000 });
    expect(ledger.settlements.filter((s) => s.netGroupId === net.netGroupId)).toHaveLength(3);
    expect(ledger.settlements.filter((s) => s.direction === 'PAY').map((s) => s.amount).sort((a, b) => a - b)).toEqual([2_000, 3_000]);
    expect(await finance.companyBalance('dc1')).toEqual({ count: 0, amount: 0, payableCount: 0, payable: 0, net: 0 });
    expect(await finance.netCompany('dc1', 'admin', {})).toMatchObject({ shipments: 0, failedAttempts: 0, net: 0 });

    const report = await finance.report(january, 'month');
    expect(report.totals.profit).toBe(before);
    expect(report.deliverySettlementsReceived).toBe(40_000);
    expect(report.deliverySettlementsPaid).toBe(5_000);
  });

  it('does not charge voided or free failed attempts', () => {
    const o = order({ deliveryAttempts: [attempt({ outcome: 'FAILED', cost: 0 }), attempt({ id: 'v', outcome: 'FAILED', voided: true }), attempt({ id: 'ok', outcome: 'FAILED', cost: 500 })] });
    expect(failedAttemptCharges(o).map((c) => [c.attemptId, c.direction, c.expected])).toEqual([['ok', 'PAY', 500]]);
  });
});

describe('report time', () => {
  it('finds the start of a local day in Asia/Amman (UTC+3)', () => {
    expect(zonedDayStart('2026-01-01', 'Asia/Amman').toISOString()).toBe('2025-12-31T21:00:00.000Z');
  });

  it('buckets instants by local date, week (Monday) and month', () => {
    const instant = at('2026-01-07T22:30:00Z'); // 01:30 on Thursday 8 Jan in Amman
    expect(localDate(instant, 'Asia/Amman')).toBe('2026-01-08');
    expect(bucketKey(instant, 'day', 'Asia/Amman')).toBe('2026-01-08');
    expect(bucketKey(instant, 'week', 'Asia/Amman')).toBe('2026-01-05');
    expect(bucketKey(instant, 'month', 'Asia/Amman')).toBe('2026-01-01');
  });

  it('makes the end day inclusive', () => {
    const range = dayRange('2026-01-01', '2026-01-02', 'Asia/Amman');
    expect([range.from.toISOString(), range.to.toISOString()]).toEqual(['2025-12-31T21:00:00.000Z', '2026-01-02T21:00:00.000Z']);
  });
});

describe('bucketKeys', () => {
  const range = dayRange('2026-01-01', '2026-02-10', 'Asia/Amman');
  it('lists every day, Monday-based week and month of the range', () => {
    expect(bucketKeys(range.from, range.to, 'day', 'Asia/Amman')).toHaveLength(41);
    expect(bucketKeys(range.from, range.to, 'week', 'Asia/Amman')).toEqual(['2025-12-29', '2026-01-05', '2026-01-12', '2026-01-19', '2026-01-26', '2026-02-02', '2026-02-09']);
    expect(bucketKeys(range.from, range.to, 'month', 'Asia/Amman')).toEqual(['2026-01-01', '2026-02-01']);
  });
});

describe('dashboard card groups', () => {
  it('cover every order status exactly once', () => {
    const grouped = Object.values(CARD_GROUPS).flat();
    expect([...grouped].sort((a, b) => a.localeCompare(b))).toEqual([...ORDER_STATUSES].sort((a, b) => a.localeCompare(b)));
  });
});
