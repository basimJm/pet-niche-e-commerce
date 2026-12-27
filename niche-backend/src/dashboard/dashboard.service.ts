import { Injectable } from '@nestjs/common';
import { FinanceService, type DateRange } from '../finance/application/finance.service.js';
import { ProductCategoryLookup } from '../finance/application/finance.repository.js';
import { salesLines } from '../finance/domain/order-financials.js';
import { OrderRepository } from '../orders/application/order.repository.js';
import { ORDER_STATUSES, type OrderStatus } from '../orders/domain/order-status.js';
import { AppConfig } from '../shared/config/app-config.module.js';
import { bucketKey, bucketKeys, localDate, type Bucket } from '../shared/domain/report-time.js';

/** Dashboard card -> the order statuses it counts. Together they cover every status once. */
export const CARD_GROUPS = {
  pending: ['NEW'],
  confirmed: ['CONFIRMED', 'SUPPLIER_ASSIGNED', 'SUPPLIER_ACCEPTED'],
  preparing: ['PREPARING', 'READY_FOR_PICKUP', 'DELIVERY_ASSIGNED'],
  inDelivery: ['SHIPPED', 'ON_DELIVERY'],
  delivered: ['DELIVERED'],
  deliveryFailed: ['DELIVERY_FAILED'],
  cancelled: ['CANCELLED', 'REJECTED'],
  returned: ['RETURNED'],
  refunded: ['REFUNDED'],
} as const satisfies Record<string, readonly OrderStatus[]>;

export type CardGroup = keyof typeof CARD_GROUPS;

@Injectable()
export class DashboardService {
  constructor(
    private readonly finance: FinanceService,
    private readonly orders: OrderRepository,
    private readonly categories: ProductCategoryLookup,
    private readonly config: AppConfig,
  ) {}

  async cards(range: DateRange) {
    const [{ events }, created, balances] = await Promise.all([
      this.finance.load(range),
      this.orders.listCreated(range),
      this.finance.openBalances(),
    ]);
    let revenue = 0;
    let netProfit = 0;
    for (const event of events) {
      revenue += event.netSales;
      netProfit += event.profit;
    }
    const orders = { total: created.length } as { total: number } & Record<CardGroup, number>;
    for (const group of Object.keys(CARD_GROUPS) as CardGroup[]) {
      const statuses: readonly OrderStatus[] = CARD_GROUPS[group];
      orders[group] = created.filter((o) => statuses.includes(o.status)).length;
    }
    return {
      revenue,
      netProfit,
      orders,
      pendingSupplierPayments: balances.supplierPayments,
      pendingDeliverySettlements: balances.deliverySettlements,
    };
  }

  async charts(range: DateRange, bucket: Bucket, top = this.config.get('DASHBOARD_TOP_ITEMS')) {
    const timeZone = this.finance.timeZone;
    const [{ orders, events }, created] = await Promise.all([this.finance.load(range), this.orders.listCreated(range)]);

    const keys = bucketKeys(range.from, range.to, bucket, timeZone);
    const money = new Map<string, { revenue: number; profit: number; supplierCost: number }>(keys.map((key) => [key, { revenue: 0, profit: 0, supplierCost: 0 }]));
    for (const event of events) {
      const key = bucketKey(event.at, bucket, timeZone);
      const row = money.get(key) ?? { revenue: 0, profit: 0, supplierCost: 0 };
      row.revenue += event.netSales;
      row.profit += event.profit;
      row.supplierCost += event.supplierCost;
      money.set(key, row);
    }
    const byDate = <T>(rows: Map<string, T>) =>
      [...rows.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => ({ date, ...value }));

    const counts = new Map<string, { orders: number }>(keys.map((key) => [key, { orders: 0 }]));
    for (const order of created) {
      const key = bucketKey(order.createdAt, bucket, timeZone);
      counts.set(key, { orders: (counts.get(key)?.orders ?? 0) + 1 });
    }

    const products = new Map<string, { productId: string; name: { ar: string; en: string }; quantity: number; netSales: number }>();
    for (const order of orders) {
      if (!order.deliveredAt || order.deliveredAt < range.from || order.deliveredAt >= range.to) continue;
      for (const line of salesLines(order)) {
        const row = products.get(line.productId) ?? { productId: line.productId, name: line.name, quantity: 0, netSales: 0 };
        row.quantity += line.quantity;
        row.netSales += line.netSales;
        products.set(line.productId, row);
      }
    }
    const rankedProducts = [...products.values()].sort((a, b) => b.netSales - a.netSales || a.productId.localeCompare(b.productId));
    const categoryOf = await this.categories.categoriesOf([...products.keys()]);
    const categories = new Map<string, { categoryId: string; name: { ar: string; en: string }; quantity: number; netSales: number }>();
    for (const row of rankedProducts) {
      const category = categoryOf.get(row.productId);
      if (!category) continue;
      const entry = categories.get(category.id) ?? { categoryId: category.id, name: category.name, quantity: 0, netSales: 0 };
      entry.quantity += row.quantity;
      entry.netSales += row.netSales;
      categories.set(category.id, entry);
    }

    return {
      bucket,
      timeZone,
      revenueOverTime: byDate(money).map(({ date, revenue }) => ({ date, revenue })),
      ordersOverTime: byDate(counts),
      salesByProduct: rankedProducts.slice(0, top),
      salesByCategory: [...categories.values()].sort((a, b) => b.netSales - a.netSales).slice(0, top),
      ordersByStatus: ORDER_STATUSES.map((status) => ({ status, count: created.filter((o) => o.status === status).length })),
      profitVsSupplierCost: byDate(money).map(({ date, profit, supplierCost }) => ({ date, profit, supplierCost })),
    };
  }

  /** Default range: the last N days ending today (inclusive), as local dates. */
  defaultRange(now = new Date()): { from: string; to: string } {
    const days = this.config.get('DASHBOARD_DEFAULT_RANGE_DAYS');
    const to = localDate(now, this.finance.timeZone);
    const [y, m, d] = to.split('-').map(Number) as [number, number, number];
    const from = new Date(Date.UTC(y, m - 1, d) - (days - 1) * 86_400_000).toISOString().slice(0, 10);
    return { from, to };
  }
}
