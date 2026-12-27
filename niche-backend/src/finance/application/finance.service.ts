import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { OrderRepository } from '../../orders/application/order.repository.js';
import type { Order } from '../../orders/domain/order.js';
import type { PageRequest } from '../../shared/application/pagination.js';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { AppError } from '../../shared/domain/app-error.js';
import { bucketKey, bucketKeys, type Bucket } from '../../shared/domain/report-time.js';
import {
  addMoney,
  companyShipments,
  emptyMoney,
  financeEvents,
  supplierAmountDue,
  type FinanceEvent,
  type Money,
} from '../domain/order-financials.js';
import { FinanceLedger, type DeliverySettlement, type SupplierPayment } from './finance.repository.js';

export interface DateRange {
  from: Date;
  to: Date;
}

export type SettlementStatus = 'PENDING' | 'SETTLED';

export interface PayableRow {
  orderId: string;
  orderNumber: string;
  supplierId: string;
  deliveredAt: Date;
  amountDue: number;
  status: SettlementStatus;
  paidAmount: number | null;
  paidAt: Date | null;
  reference?: string;
  note?: string;
}

export interface ShipmentRow {
  orderId: string;
  orderNumber: string;
  attemptId: string;
  companyId: string;
  /** RECEIVE: delivered shipment (the company owes the store). PAY: failed attempt (the store owes the company its cost). */
  direction: 'RECEIVE' | 'PAY';
  /** Set for delivered shipments only. */
  deliveredAt: Date | null;
  /** When the attempt ended, delivered or failed. */
  occurredAt: Date;
  expected: number;
  status: SettlementStatus;
  receivedAmount: number | null;
  receivedAt: Date | null;
  netGroupId: string | null;
  note?: string;
}

export interface Balance {
  count: number;
  amount: number;
}

/** `count`/`amount` are what the company owes the store; `payable` is the cost of failed attempts the store owes it. */
export interface DeliveryBalance extends Balance {
  payableCount: number;
  payable: number;
  net: number;
}

export interface NetSettlement {
  companyId: string;
  netGroupId: string;
  shipments: number;
  failedAttempts: number;
  received: number;
  paid: number;
  /** Positive: the company hands over this amount. Negative: the store pays the company. */
  net: number;
}

export interface FinanceReport {
  totals: Money;
  /** Delivered orders counted in the range. */
  deliveredOrders: number;
  returns: {
    afterDelivery: { orders: number; refunded: number };
    deliveryFailed: { orders: number; deliveryLoss: number };
  };
  /** Cash movements recorded in the range. */
  supplierPaymentsMade: number;
  deliverySettlementsReceived: number;
  deliverySettlementsPaid: number;
  /** All-time open balances. */
  pendingSupplierPayments: Balance;
  pendingDeliverySettlements: DeliveryBalance;
  series: ({ date: string; deliveredOrders: number } & Money)[];
}

const paginate = <T>(rows: T[], page: PageRequest) => ({ items: rows.slice(page.skip, page.skip + page.limit), total: rows.length });

@Injectable()
export class FinanceService {
  constructor(
    private readonly orders: OrderRepository,
    private readonly ledger: FinanceLedger,
    private readonly config: AppConfig,
  ) {}

  get timeZone() {
    return this.config.get('REPORT_TIMEZONE');
  }

  // ---- supplier payments: one per (order, supplier) ----

  private async payableRows(orders: Order[], supplierId?: string): Promise<PayableRow[]> {
    const payments = await this.ledger.listPayments({ orderIds: orders.map((o) => o.id), supplierId });
    const paid = new Map(payments.map((p) => [`${p.orderId}:${p.supplierId}`, p]));
    const rows: PayableRow[] = [];
    for (const order of orders) {
      if (!order.deliveredAt) continue;
      const suppliers = [...new Set(order.items.map((i) => i.supplierId))].filter((id) => !supplierId || id === supplierId);
      for (const id of suppliers) {
        const payment = paid.get(`${order.id}:${id}`);
        rows.push({
          orderId: order.id,
          orderNumber: order.orderNumber,
          supplierId: id,
          deliveredAt: order.deliveredAt,
          amountDue: supplierAmountDue(order, id),
          status: payment ? 'SETTLED' : 'PENDING',
          paidAmount: payment?.amount ?? null,
          paidAt: payment?.paidAt ?? null,
          reference: payment?.reference,
          note: payment?.note,
        });
      }
    }
    return rows;
  }

  async listSupplierPayables(
    filter: { supplierId?: string; status?: SettlementStatus; from?: Date; to?: Date },
    page: PageRequest,
    direction: 1 | -1 = -1,
  ) {
    const orders = await this.orders.findDelivered({ supplierId: filter.supplierId });
    const rows = (await this.payableRows(orders, filter.supplierId))
      .filter((r) => !filter.status || r.status === filter.status)
      .filter((r) => (!filter.from || r.deliveredAt >= filter.from) && (!filter.to || r.deliveredAt < filter.to))
      .sort((a, b) => direction * (a.deliveredAt.getTime() - b.deliveredAt.getTime()));
    const pending = rows.filter((r) => r.status === 'PENDING');
    return {
      ...paginate(rows, page),
      pending: { count: pending.length, amount: pending.reduce((sum, r) => sum + r.amountDue, 0) },
    };
  }

  async markSupplierPaid(
    orderRef: string,
    supplierId: string,
    adminId: string,
    input: { amount?: number; reference?: string; note?: string },
    now = new Date(),
  ): Promise<PayableRow> {
    const order = await this.requireOrder(orderRef);
    if (!order.items.some((i) => i.supplierId === supplierId)) throw new AppError('RESOURCE_NOT_FOUND');
    if (!order.deliveredAt) throw new AppError('FINANCE_NOT_SETTLEABLE');
    const payment: SupplierPayment = {
      orderId: order.id,
      supplierId,
      amount: input.amount ?? supplierAmountDue(order, supplierId),
      paidAt: now,
      adminId,
      reference: input.reference,
      note: input.note,
    };
    if (!(await this.ledger.addPayment(payment))) throw new AppError('FINANCE_ALREADY_SETTLED');
    return (await this.payableRows([order], supplierId))[0] as PayableRow;
  }

  async undoSupplierPayment(orderRef: string, supplierId: string): Promise<PayableRow> {
    const order = await this.requireOrder(orderRef);
    if (!(await this.ledger.removePayment(order.id, supplierId))) throw new AppError('RESOURCE_NOT_FOUND');
    return (await this.payableRows([order], supplierId))[0] as PayableRow;
  }

  // ---- delivery settlements: one per shipment (delivered) or failed attempt (owed to the company) ----

  private async shipmentRows(orders: Order[], companyId?: string): Promise<ShipmentRow[]> {
    const settlements = await this.ledger.listSettlements({ orderIds: orders.map((o) => o.id), companyId });
    const recorded = new Map(settlements.map((s) => [`${s.orderId}:${s.attemptId}`, s]));
    const rows: ShipmentRow[] = [];
    for (const order of orders) {
      for (const shipment of companyShipments(order)) {
        if (companyId && shipment.companyId !== companyId) continue;
        const settlement = recorded.get(`${order.id}:${shipment.attemptId}`);
        rows.push({
          orderId: order.id,
          orderNumber: order.orderNumber,
          attemptId: shipment.attemptId,
          companyId: shipment.companyId,
          direction: shipment.direction,
          deliveredAt: shipment.direction === 'RECEIVE' ? shipment.occurredAt : null,
          occurredAt: shipment.occurredAt,
          expected: shipment.expected,
          status: settlement ? 'SETTLED' : 'PENDING',
          receivedAmount: settlement?.amount ?? null,
          receivedAt: settlement?.receivedAt ?? null,
          netGroupId: settlement?.netGroupId ?? null,
          note: settlement?.note,
        });
      }
    }
    return rows;
  }

  private static balanceOf(rows: ShipmentRow[]): DeliveryBalance {
    const pending = rows.filter((r) => r.status === 'PENDING');
    const receive = pending.filter((r) => r.direction === 'RECEIVE');
    const pay = pending.filter((r) => r.direction === 'PAY');
    const receivable = receive.reduce((sum, r) => sum + r.expected, 0);
    const payable = pay.reduce((sum, r) => sum + r.expected, 0);
    return { count: receive.length, amount: receivable, payableCount: pay.length, payable, net: receivable - payable };
  }

  async listShipmentSettlements(
    filter: { companyId?: string; status?: SettlementStatus; direction?: 'RECEIVE' | 'PAY'; from?: Date; to?: Date },
    page: PageRequest,
    direction: 1 | -1 = -1,
  ) {
    const orders = await this.orders.findWithShipments({ companyId: filter.companyId });
    const all = await this.shipmentRows(orders, filter.companyId);
    const rows = all
      .filter((r) => !filter.status || r.status === filter.status)
      .filter((r) => !filter.direction || r.direction === filter.direction)
      .filter((r) => (!filter.from || r.occurredAt >= filter.from) && (!filter.to || r.occurredAt < filter.to))
      .sort((a, b) => direction * (a.occurredAt.getTime() - b.occurredAt.getTime()));
    return { ...paginate(rows, page), pending: FinanceService.balanceOf(all) };
  }

  /** What a company owes the store and what the store owes it, all time. */
  async companyBalance(companyId: string): Promise<DeliveryBalance> {
    const orders = await this.orders.findWithShipments({ companyId });
    return FinanceService.balanceOf(await this.shipmentRows(orders, companyId));
  }

  async markShipmentReceived(
    orderRef: string,
    attemptId: string,
    adminId: string,
    input: { amount?: number; note?: string },
    now = new Date(),
  ): Promise<ShipmentRow> {
    const order = await this.requireOrder(orderRef);
    const shipment = companyShipments(order).find((s) => s.attemptId === attemptId);
    if (!shipment) throw new AppError('FINANCE_NOT_SETTLEABLE');
    const settlement: DeliverySettlement = {
      orderId: order.id,
      attemptId,
      companyId: shipment.companyId,
      direction: shipment.direction,
      amount: input.amount ?? shipment.expected,
      receivedAt: now,
      adminId,
      note: input.note,
    };
    if (!(await this.ledger.addSettlement(settlement))) throw new AppError('FINANCE_ALREADY_SETTLED');
    return (await this.shipmentRows([order])).find((r) => r.attemptId === attemptId) as ShipmentRow;
  }

  /**
   * Closes every pending shipment and failed-attempt charge of one company in a single netted settlement:
   * the company hands over `received - paid` (negative means the store pays the company).
   */
  async netCompany(companyId: string, adminId: string, input: { note?: string }, now = new Date()): Promise<NetSettlement> {
    const orders = await this.orders.findWithShipments({ companyId });
    const pending = (await this.shipmentRows(orders, companyId)).filter((r) => r.status === 'PENDING');
    const netGroupId = randomUUID();
    const result: NetSettlement = { companyId, netGroupId, shipments: 0, failedAttempts: 0, received: 0, paid: 0, net: 0 };
    for (const row of pending) {
      const added = await this.ledger.addSettlement({
        orderId: row.orderId,
        attemptId: row.attemptId,
        companyId,
        direction: row.direction,
        amount: row.expected,
        netGroupId,
        receivedAt: now,
        adminId,
        note: input.note,
      });
      if (!added) continue;
      if (row.direction === 'RECEIVE') {
        result.shipments += 1;
        result.received += row.expected;
      } else {
        result.failedAttempts += 1;
        result.paid += row.expected;
      }
    }
    result.net = result.received - result.paid;
    return result;
  }

  async undoShipmentSettlement(orderRef: string, attemptId: string): Promise<ShipmentRow> {
    const order = await this.requireOrder(orderRef);
    if (!(await this.ledger.removeSettlement(order.id, attemptId))) throw new AppError('RESOURCE_NOT_FOUND');
    const row = (await this.shipmentRows([order])).find((r) => r.attemptId === attemptId);
    if (!row) throw new AppError('RESOURCE_NOT_FOUND');
    return row;
  }

  // ---- reports ----

  /** All-time open balances; they are not tied to a period. */
  async openBalances(): Promise<{ supplierPayments: Balance; deliverySettlements: DeliveryBalance }> {
    const orders = await this.orders.findDelivered({});
    const shipmentOrders = await this.orders.findWithShipments({});
    const [payables, shipments] = await Promise.all([this.payableRows(orders), this.shipmentRows(shipmentOrders)]);
    const pendingPayables = payables.filter((r) => r.status === 'PENDING');
    return {
      supplierPayments: { count: pendingPayables.length, amount: pendingPayables.reduce((sum, r) => sum + r.amountDue, 0) },
      deliverySettlements: FinanceService.balanceOf(shipments),
    };
  }

  /** Orders and the finance events that fall in the range. */
  async load(range: DateRange): Promise<{ orders: Order[]; events: FinanceEvent[] }> {
    const orders = await this.orders.findForFinance(range);
    const events = orders.flatMap(financeEvents).filter((e) => e.at >= range.from && e.at < range.to);
    return { orders, events };
  }

  async report(range: DateRange, bucket: Bucket): Promise<FinanceReport> {
    const { orders, events } = await this.load(range);
    const totals = events.reduce((sum, e) => addMoney(sum, e), emptyMoney());
    const byOrder = new Map(orders.map((o) => [o.id, o]));

    const buckets = new Map<string, { deliveredOrders: number } & Money>(
      bucketKeys(range.from, range.to, bucket, this.timeZone).map((key) => [key, { deliveredOrders: 0, ...emptyMoney() }]),
    );
    for (const event of events) {
      const key = bucketKey(event.at, bucket, this.timeZone);
      const current = buckets.get(key) ?? { deliveredOrders: 0, ...emptyMoney() };
      buckets.set(key, { ...addMoney(current, event), deliveredOrders: current.deliveredOrders + (event.kind === 'DELIVERED' ? 1 : 0) });
    }

    const returnedAfter = events.filter((e) => e.kind === 'DELIVERED' && byOrder.get(e.orderId)?.returnKind === 'AFTER_DELIVERY');
    const failedReturns = new Set(
      events.filter((e) => e.kind === 'FAILED_ATTEMPT' && byOrder.get(e.orderId)?.returnKind === 'DELIVERY_FAILED').map((e) => e.orderId),
    );

    const [payments, settlements, balances] = await Promise.all([
      this.ledger.listPayments({ from: range.from, to: range.to }),
      this.ledger.listSettlements({ from: range.from, to: range.to }),
      this.openBalances(),
    ]);

    return {
      totals,
      deliveredOrders: events.filter((e) => e.kind === 'DELIVERED').length,
      returns: {
        afterDelivery: { orders: returnedAfter.length, refunded: returnedAfter.reduce((sum, e) => sum + e.refunds, 0) },
        deliveryFailed: {
          orders: failedReturns.size,
          deliveryLoss: events.filter((e) => failedReturns.has(e.orderId)).reduce((sum, e) => sum + e.failedDeliveryLoss, 0),
        },
      },
      supplierPaymentsMade: payments.reduce((sum, p) => sum + p.amount, 0),
      deliverySettlementsReceived: settlements.filter((s) => s.direction !== 'PAY').reduce((sum, s) => sum + s.amount, 0),
      deliverySettlementsPaid: settlements.filter((s) => s.direction === 'PAY').reduce((sum, s) => sum + s.amount, 0),
      pendingSupplierPayments: balances.supplierPayments,
      pendingDeliverySettlements: balances.deliverySettlements,
      series: [...buckets.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, value]) => ({ date, ...value })),
    };
  }

  private async requireOrder(ref: string): Promise<Order> {
    const order = await this.orders.findByIdOrNumber(ref);
    if (!order) throw new AppError('RESOURCE_NOT_FOUND');
    return order;
  }
}
