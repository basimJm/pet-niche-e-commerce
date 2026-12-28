import { z } from 'zod';
import { Id, IsoDateTime, LocalizedText, Money } from '../../shared/swagger/common-schemas.js';
import { ORDER_STATUSES } from '../../orders/domain/order-status.js';
import { AdminFinanceBalance, AdminFinanceDeliveryBalance } from '../finance/admin-finance.schemas.js';

const Count = z.number().int();

export const AdminDashboardOrderCounts = z
  .strictObject({
    total: Count,
    pending: Count,
    confirmed: Count,
    preparing: Count,
    inDelivery: Count,
    delivered: Count,
    deliveryFailed: Count,
    cancelled: Count,
    returned: Count,
    refunded: Count,
  })
  .meta({ id: 'AdminDashboardOrderCounts' });

export const AdminDashboardCards = z
  .strictObject({
    revenue: Money,
    netProfit: Money,
    orders: AdminDashboardOrderCounts,
    pendingSupplierPayments: AdminFinanceBalance,
    pendingDeliverySettlements: AdminFinanceDeliveryBalance,
  })
  .meta({ id: 'AdminDashboardCards' });

export const AdminDashboardCardsMeta = z.strictObject({ from: IsoDateTime, to: IsoDateTime, timeZone: z.string() });
export const AdminDashboardChartsMeta = z.strictObject({ from: IsoDateTime, to: IsoDateTime });

const Bucketed = { date: z.string() };

export const AdminDashboardCharts = z
  .strictObject({
    bucket: z.enum(['day', 'week', 'month']),
    timeZone: z.string(),
    revenueOverTime: z.array(z.strictObject({ ...Bucketed, revenue: Money })),
    ordersOverTime: z.array(z.strictObject({ ...Bucketed, orders: Count })),
    salesByProduct: z.array(z.strictObject({ productId: Id, name: LocalizedText, quantity: Count, netSales: Money })),
    salesByCategory: z.array(z.strictObject({ categoryId: Id, name: LocalizedText, quantity: Count, netSales: Money })),
    ordersByStatus: z.array(z.strictObject({ status: z.enum(ORDER_STATUSES), count: Count })),
    profitVsSupplierCost: z.array(z.strictObject({ ...Bucketed, profit: z.number().int(), supplierCost: Money })),
  })
  .meta({ id: 'AdminDashboardCharts' });
