import { deliveryCostTotal, type Order } from '../../orders/domain/order.js';

export interface Money {
  gross: number;
  discounts: number;
  netSales: number;
  refunds: number;
  supplierCost: number;
  supplierRefunds: number;
  shippingRevenue: number;
  /** Delivery cost of orders that were delivered (all their attempts). */
  deliveryCost: number;
  /** Delivery cost of failed attempts on orders that were never delivered: a pure loss. */
  failedDeliveryLoss: number;
  /** Net sales - refunds - supplier cost + supplier refunds + (fee - delivery cost) - failed delivery loss. */
  profit: number;
}

export const emptyMoney = (): Money => ({
  gross: 0,
  discounts: 0,
  netSales: 0,
  refunds: 0,
  supplierCost: 0,
  supplierRefunds: 0,
  shippingRevenue: 0,
  deliveryCost: 0,
  failedDeliveryLoss: 0,
  profit: 0,
});

export function addMoney(total: Money, part: Money): Money {
  return Object.fromEntries(
    (Object.keys(total) as (keyof Money)[]).map((key) => [key, total[key] + part[key]]),
  ) as unknown as Money;
}

export interface FinanceEvent extends Money {
  /** DELIVERED: counted at the delivery time. FAILED_ATTEMPT: a loss at the time the attempt failed. */
  kind: 'DELIVERED' | 'FAILED_ATTEMPT';
  at: Date;
  orderId: string;
}

/**
 * Turns an order into the finance events it causes.
 * An order that was delivered counts in full at its delivery time, even if it was returned or refunded later
 * (the refund is subtracted). An order never delivered counts no sales; each failed attempt is a loss.
 */
export function financeEvents(order: Order): FinanceEvent[] {
  if (order.deliveredAt) {
    const refunds = order.refunds.filter((r) => !r.voided);
    const money = emptyMoney();
    money.gross = order.grossAmount;
    money.discounts = order.discountAmount;
    money.netSales = order.subtotal;
    money.refunds = refunds.reduce((sum, r) => sum + r.amount, 0);
    money.supplierRefunds = refunds.reduce((sum, r) => sum + r.supplierRefund, 0);
    money.supplierCost = order.items.reduce((sum, item) => sum + item.supplierCost * item.quantity, 0);
    money.shippingRevenue = order.deliveryFee;
    money.deliveryCost = deliveryCostTotal(order);
    money.profit =
      money.netSales - money.refunds - money.supplierCost + money.supplierRefunds + (money.shippingRevenue - money.deliveryCost);
    return [{ kind: 'DELIVERED', at: order.deliveredAt, orderId: order.id, ...money }];
  }
  return order.deliveryAttempts
    .filter((a) => !a.voided && a.outcome === 'FAILED' && a.cost > 0)
    .map((a) => ({
      ...emptyMoney(),
      kind: 'FAILED_ATTEMPT' as const,
      at: a.endedAt ?? order.updatedAt,
      orderId: order.id,
      failedDeliveryLoss: a.cost,
      profit: -a.cost,
    }));
}

export interface SalesLine {
  productId: string;
  name: Order['items'][number]['name'];
  quantity: number;
  /** Sale price x quantity. */
  netSales: number;
}

/** Items of a delivered order, as sold to the customer (not after a supplier switch). */
export const salesLines = (order: Order): SalesLine[] =>
  order.deliveredAt
    ? order.items.map((item) => ({
        productId: item.productId,
        name: item.name,
        quantity: item.quantity,
        netSales: item.salePrice * item.quantity,
      }))
    : [];

/** What the store owes one supplier for a delivered order: cost of the items it supplies minus what it already gave back. */
export function supplierAmountDue(order: Order, supplierId: string): number {
  if (!order.deliveredAt) return 0;
  const cost = order.items.filter((i) => i.supplierId === supplierId).reduce((sum, i) => sum + i.supplierCost * i.quantity, 0);
  const back = order.refunds.filter((r) => !r.voided && r.supplierId === supplierId).reduce((sum, r) => sum + r.supplierRefund, 0);
  return Math.max(0, cost - back);
}

export interface ShipmentExpectation {
  attemptId: string;
  companyId: string;
  /** RECEIVE: delivered shipment, the company hands over cash. PAY: failed attempt, the store owes the company its cost. */
  direction: 'RECEIVE' | 'PAY';
  /** RECEIVE: what the customer paid minus the company's own cost. PAY: the cost of the failed attempt. */
  expected: number;
  /** When the attempt ended (delivered or failed). */
  occurredAt: Date;
}

/** Delivered shipments of an order. The company collects the customer's payment and keeps its delivery cost. */
export function deliveredShipments(order: Order): ShipmentExpectation[] {
  return order.deliveryAttempts
    .filter((a) => !a.voided && a.outcome === 'DELIVERED')
    .map((a) => ({
      attemptId: a.id,
      companyId: a.companyId,
      direction: 'RECEIVE' as const,
      expected: Math.max(0, order.total - a.cost),
      occurredAt: a.endedAt ?? order.deliveredAt ?? order.updatedAt,
    }));
}

/**
 * Failed attempts collect no cash, so their cost is owed to the company. The cost already reduced profit when
 * the attempt failed (see `financeEvents`); settling it only moves money and never touches profit again.
 */
export function failedAttemptCharges(order: Order): ShipmentExpectation[] {
  return order.deliveryAttempts
    .filter((a) => !a.voided && a.outcome === 'FAILED' && a.cost > 0)
    .map((a) => ({
      attemptId: a.id,
      companyId: a.companyId,
      direction: 'PAY' as const,
      expected: a.cost,
      occurredAt: a.endedAt ?? order.updatedAt,
    }));
}

/** Everything the company settles for one order: delivered shipments and failed-attempt charges. */
export const companyShipments = (order: Order): ShipmentExpectation[] => [...deliveredShipments(order), ...failedAttemptCharges(order)];
