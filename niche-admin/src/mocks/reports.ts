import type { AdminComponents } from '@niche/api-client';
import { iso, type Store } from './seed';

type S = AdminComponents['schemas'];
type Bucket = 'day' | 'week' | 'month';
const MAX_DAYS = 120;
const MONEY_KEYS = ['gross', 'discounts', 'netSales', 'refunds', 'supplierCost', 'supplierRefunds', 'shippingRevenue', 'deliveryCost', 'failedDeliveryLoss', 'profit'] as const;

const day = (value: string) => value.slice(0, 10);
const addDays = (date: string, amount: number) => new Date(Date.parse(date) + amount * 86_400_000).toISOString().slice(0, 10);

export function range(query: URLSearchParams) {
  const to = query.get('to') ?? day(iso(0));
  const from = query.get('from') ?? addDays(to, -29);
  return { from, to, valid: from <= to };
}

const bucketKey = (date: string, bucket: Bucket) => {
  if (bucket === 'day') return date;
  if (bucket === 'month') return `${date.slice(0, 7)}-01`;
  const weekday = (new Date(date).getUTCDay() + 6) % 7;
  return addDays(date, -weekday);
};

type Money = Record<(typeof MONEY_KEYS)[number], number>;
const zero = (): Money => Object.fromEntries(MONEY_KEYS.map((key) => [key, 0])) as Money;

function orderMoney(order: S['AdminOrder']): Money {
  const supplierCost = order.items.reduce((sum, item) => sum + item.supplierCost * item.quantity, 0);
  const failed = order.deliveryAttempts.filter((a) => a.outcome === 'FAILED' && !a.voided).reduce((sum, a) => sum + a.cost, 0);
  const counted = order.deliveredAt !== null;
  const money = zero();
  if (counted) {
    Object.assign(money, { gross: order.grossAmount, discounts: order.discountAmount, netSales: order.subtotal, refunds: order.refundedAmount, supplierCost, shippingRevenue: order.deliveryFee, deliveryCost: order.deliveryCostTotal - failed });
  }
  money.failedDeliveryLoss = failed;
  money.profit = money.netSales - money.refunds - money.supplierCost + (money.shippingRevenue - money.deliveryCost) - money.failedDeliveryLoss;
  return money;
}

const stamp = (order: S['AdminOrder']) => day(order.deliveredAt ?? order.updatedAt);

export function report(store: Store, query: URLSearchParams): S['AdminFinanceReport'] {
  const { from, to } = range(query);
  const bucket = (query.get('bucket') ?? 'day') as Bucket;
  const inRange = store.orders.filter((o) => stamp(o) >= from && stamp(o) <= to);
  const totals = zero();
  const series = new Map<string, S['AdminFinanceSeriesPoint']>();
  const days = Math.min(MAX_DAYS, (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1);
  for (let offset = 0; offset < days; offset += 1) {
    const key = bucketKey(addDays(from, offset), bucket);
    if (!series.has(key)) series.set(key, { ...zero(), date: key, deliveredOrders: 0 });
  }
  let deliveredOrders = 0;
  for (const order of inRange) {
    const money = orderMoney(order);
    const point = series.get(bucketKey(stamp(order), bucket));
    for (const key of MONEY_KEYS) {
      totals[key] += money[key];
      if (point) point[key] += money[key];
    }
    if (order.deliveredAt) {
      deliveredOrders += 1;
      if (point) point.deliveredOrders += 1;
    }
  }
  const returned = (kind: string) => inRange.filter((o) => o.returnKind === kind);
  const payables = supplierPayables(store);
  const settlements = deliverySettlements(store);
  const sum = (rows: { amount: number }[]) => rows.reduce((total, row) => total + row.amount, 0);
  return {
    totals, deliveredOrders,
    returns: {
      afterDelivery: { orders: returned('AFTER_DELIVERY').length, refunded: returned('AFTER_DELIVERY').reduce((total, o) => total + o.refundedAmount, 0) },
      deliveryFailed: { orders: returned('DELIVERY_FAILED').length, deliveryLoss: returned('DELIVERY_FAILED').reduce((total, o) => total + o.deliveryCostTotal, 0) },
    },
    supplierPaymentsMade: sum(payables.filter((p) => p.status === 'SETTLED').map((p) => ({ amount: p.paidAmount as number }))),
    deliverySettlementsReceived: sum(settlements.filter((s) => s.status === 'SETTLED' && s.direction === 'RECEIVE').map((s) => ({ amount: s.receivedAmount as number }))),
    deliverySettlementsPaid: sum(settlements.filter((s) => s.status === 'SETTLED' && s.direction === 'PAY').map((s) => ({ amount: s.receivedAmount as number }))),
    pendingSupplierPayments: pending(payables.filter((p) => p.status === 'PENDING').map((p) => p.amountDue)),
    pendingDeliverySettlements: deliveryBalance(settlements),
    series: [...series.values()],
  };
}

const pending = (amounts: number[]) => ({ count: amounts.length, amount: amounts.reduce((total, amount) => total + amount, 0) });

export function deliveryBalance(rows: S['AdminFinanceShipmentSettlement'][]): S['AdminFinanceDeliveryBalance'] {
  const open = rows.filter((r) => r.status === 'PENDING');
  const receive = open.filter((r) => r.direction === 'RECEIVE');
  const pay = open.filter((r) => r.direction === 'PAY');
  const amount = receive.reduce((total, r) => total + r.expected, 0);
  const payable = pay.reduce((total, r) => total + r.expected, 0);
  return { count: receive.length, amount, payableCount: pay.length, payable, net: amount - payable };
}

export function supplierPayables(store: Store): S['AdminFinanceSupplierPayable'][] {
  return store.orders.filter((o) => o.deliveredAt).flatMap((order) =>
    order.suppliers.map((supplier) => {
      const paid = store.supplierPaid.get(`${order.id}:${supplier.supplierId}`);
      const amountDue = order.items.filter((i) => i.supplierId === supplier.supplierId).reduce((total, i) => total + i.supplierCost * i.quantity, 0);
      return {
        orderId: order.id, orderNumber: order.orderNumber, supplierId: supplier.supplierId, deliveredAt: order.deliveredAt as string, amountDue,
        status: paid ? 'SETTLED' : 'PENDING', paidAmount: paid?.amount ?? null, paidAt: paid?.at ?? null, ...(paid?.reference ? { reference: paid.reference } : {}),
      } as S['AdminFinanceSupplierPayable'];
    }),
  );
}

export function deliverySettlements(store: Store): S['AdminFinanceShipmentSettlement'][] {
  return store.orders.flatMap((order) =>
    order.deliveryAttempts
      .filter((a) => !a.voided && (a.outcome === 'DELIVERED' || (a.outcome === 'FAILED' && a.cost > 0)))
      .map((attempt) => {
        const received = store.deliveryReceived.get(`${order.id}:${attempt.id}`);
        const direction = attempt.outcome === 'DELIVERED' ? 'RECEIVE' : 'PAY';
        return {
          orderId: order.id, orderNumber: order.orderNumber, attemptId: attempt.id, companyId: attempt.companyId, direction, deliveredAt: order.deliveredAt,
          occurredAt: attempt.endedAt as string, expected: direction === 'RECEIVE' ? order.total - attempt.cost : attempt.cost,
          status: received ? 'SETTLED' : 'PENDING', receivedAmount: received?.amount ?? null, receivedAt: received?.at ?? null, netGroupId: received?.netGroupId ?? null,
        } as S['AdminFinanceShipmentSettlement'];
      }),
  );
}

export function cards(store: Store, query: URLSearchParams): S['AdminDashboardCards'] {
  const { from, to } = range(query);
  const money = report(store, query).totals;
  const created = store.orders.filter((o) => day(o.createdAt) >= from && day(o.createdAt) <= to);
  const count = (...statuses: string[]) => created.filter((o) => statuses.includes(o.status)).length;
  return {
    revenue: money.netSales, netProfit: money.profit,
    orders: {
      total: created.length, pending: count('NEW'), confirmed: count('CONFIRMED', 'SUPPLIER_ASSIGNED', 'SUPPLIER_ACCEPTED'), preparing: count('PREPARING', 'READY_FOR_PICKUP'),
      inDelivery: count('DELIVERY_ASSIGNED', 'SHIPPED', 'ON_DELIVERY'), delivered: count('DELIVERED'), deliveryFailed: count('DELIVERY_FAILED'), cancelled: count('CANCELLED', 'REJECTED'),
      returned: count('RETURNED'), refunded: count('REFUNDED'),
    },
    pendingSupplierPayments: pending(supplierPayables(store).filter((p) => p.status === 'PENDING').map((p) => p.amountDue)),
    pendingDeliverySettlements: deliveryBalance(deliverySettlements(store)),
  };
}

export function charts(store: Store, query: URLSearchParams): S['AdminDashboardCharts'] {
  const { from, to } = range(query);
  const bucket = (query.get('bucket') ?? 'day') as Bucket;
  const top = Number(query.get('top') ?? 5);
  const series = report(store, query).series;
  const sold = store.orders.filter((o) => o.deliveredAt && stamp(o) >= from && stamp(o) <= to);
  const byProduct = new Map<string, { quantity: number; netSales: number }>();
  const byCategory = new Map<string, { quantity: number; netSales: number }>();
  for (const item of sold.flatMap((o) => o.items)) {
    const category = store.products.find((p) => p.id === item.productId)?.categoryId as string;
    for (const [map, key] of [[byProduct, item.productId], [byCategory, category]] as const) {
      const row = map.get(key) ?? { quantity: 0, netSales: 0 };
      map.set(key, { quantity: row.quantity + item.quantity, netSales: row.netSales + item.salePrice * item.quantity });
    }
  }
  const ranked = (map: Map<string, { quantity: number; netSales: number }>) => [...map.entries()].sort((a, b) => b[1].netSales - a[1].netSales).slice(0, top);
  const statuses = new Map<string, number>();
  for (const order of store.orders) statuses.set(order.status, (statuses.get(order.status) ?? 0) + 1);
  const created = new Map<string, number>(series.map((p) => [p.date, 0]));
  for (const order of store.orders) {
    const key = bucketKey(day(order.createdAt), bucket);
    if (created.has(key)) created.set(key, (created.get(key) as number) + 1);
  }
  return {
    bucket, timeZone: 'Asia/Amman',
    revenueOverTime: series.map((p) => ({ date: p.date, revenue: p.netSales })),
    ordersOverTime: [...created.entries()].map(([date, orders]) => ({ date, orders })),
    salesByProduct: ranked(byProduct).map(([productId, row]) => ({ productId, name: (store.products.find((p) => p.id === productId) as S['AdminProduct']).name, ...row })),
    salesByCategory: ranked(byCategory).map(([categoryId, row]) => ({ categoryId, name: (store.categories.find((c) => c.id === categoryId) as S['AdminCategory']).name, ...row })),
    ordersByStatus: [...statuses.entries()].map(([status, count]) => ({ status: status as S['AdminOrder']['status'], count })),
    profitVsSupplierCost: series.map((p) => ({ date: p.date, profit: p.profit, supplierCost: p.supplierCost })),
  };
}
