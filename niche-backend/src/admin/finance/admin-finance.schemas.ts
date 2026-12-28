import { z } from 'zod';
import { Id, IsoDateTime, Money, pageMetaWith } from '../../shared/swagger/common-schemas.js';

const Settlement = z.enum(['PENDING', 'SETTLED']);
const Count = z.number().int();

export const AdminFinanceMoney = z
  .strictObject({
    gross: Money,
    discounts: Money,
    netSales: Money,
    refunds: Money,
    supplierCost: Money,
    supplierRefunds: Money,
    shippingRevenue: Money,
    deliveryCost: Money,
    failedDeliveryLoss: Money,
    profit: Money,
  })
  .meta({ id: 'AdminFinanceMoney' });

export const AdminFinanceBalance = z.strictObject({ count: Count, amount: Money }).meta({ id: 'AdminFinanceBalance' });

export const AdminFinanceDeliveryBalance = z
  .strictObject({ count: Count, amount: Money, payableCount: Count, payable: Money, net: z.number().int() })
  .meta({ id: 'AdminFinanceDeliveryBalance' });

export const AdminFinanceSeriesPoint = AdminFinanceMoney.extend({ date: z.string(), deliveredOrders: Count })
  .strict()
  .meta({ id: 'AdminFinanceSeriesPoint' });

export const AdminFinanceReport = z
  .strictObject({
    totals: AdminFinanceMoney,
    deliveredOrders: Count,
    returns: z.strictObject({
      afterDelivery: z.strictObject({ orders: Count, refunded: Money }),
      deliveryFailed: z.strictObject({ orders: Count, deliveryLoss: Money }),
    }),
    supplierPaymentsMade: Money,
    deliverySettlementsReceived: Money,
    deliverySettlementsPaid: Money,
    pendingSupplierPayments: AdminFinanceBalance,
    pendingDeliverySettlements: AdminFinanceDeliveryBalance,
    series: z.array(AdminFinanceSeriesPoint),
  })
  .meta({ id: 'AdminFinanceReport' });

export const AdminFinanceReportMeta = z.strictObject({ from: IsoDateTime, to: IsoDateTime, timeZone: z.string() });

export const AdminFinanceSupplierPayable = z
  .strictObject({
    orderId: Id,
    orderNumber: z.string(),
    supplierId: Id,
    deliveredAt: IsoDateTime,
    amountDue: Money,
    status: Settlement,
    paidAmount: Money.nullable(),
    paidAt: IsoDateTime.nullable(),
    reference: z.string().optional(),
    note: z.string().optional(),
  })
  .meta({ id: 'AdminFinanceSupplierPayable' });

export const AdminFinanceShipmentSettlement = z
  .strictObject({
    orderId: Id,
    orderNumber: z.string(),
    attemptId: z.string(),
    companyId: Id,
    direction: z.enum(['RECEIVE', 'PAY']),
    deliveredAt: IsoDateTime.nullable(),
    occurredAt: IsoDateTime,
    expected: Money,
    status: Settlement,
    receivedAmount: Money.nullable(),
    receivedAt: IsoDateTime.nullable(),
    netGroupId: z.string().nullable(),
    note: z.string().optional(),
  })
  .meta({ id: 'AdminFinanceShipmentSettlement' });

export const AdminFinanceNetSettlement = z
  .strictObject({
    companyId: Id,
    netGroupId: z.string(),
    shipments: Count,
    failedAttempts: Count,
    received: Money,
    paid: Money,
    net: z.number().int(),
  })
  .meta({ id: 'AdminFinanceNetSettlement' });

export const AdminFinancePayablesMeta = pageMetaWith({ pending: AdminFinanceBalance });
export const AdminFinanceShipmentsMeta = pageMetaWith({ pending: AdminFinanceDeliveryBalance });
