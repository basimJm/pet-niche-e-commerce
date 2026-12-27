import { Injectable } from '@nestjs/common';
import { OrderRepository } from '../../orders/application/order.repository.js';
import type { PageRequest } from '../../shared/application/pagination.js';
import { FinanceService } from './finance.service.js';

export interface SupplierSummary {
  outstanding: { orders: number; amount: number };
  paid: { orders: number; amount: number };
  performance: {
    orders: number;
    delivered: number;
    /** Orders where this supplier declined or an item was switched away from it. */
    problemOrders: number;
    /** problemOrders / orders, 0 when there are no orders. */
    problemRate: number;
  };
}

@Injectable()
export class SupplierReportService {
  constructor(
    private readonly orders: OrderRepository,
    private readonly finance: FinanceService,
  ) {}

  async summary(supplierId: string): Promise<SupplierSummary> {
    const page: PageRequest = { page: 1, limit: Number.MAX_SAFE_INTEGER, skip: 0 };
    const [orders, payables] = await Promise.all([
      this.orders.findBySupplier(supplierId),
      this.finance.listSupplierPayables({ supplierId }, page),
    ]);
    const settled = payables.items.filter((r) => r.status === 'SETTLED');
    const problemOrders = orders.filter(
      (o) =>
        o.suppliers.some((s) => s.supplierId === supplierId && s.status === 'DECLINED') ||
        o.items.some((i) => i.switches.some((sw) => sw.fromSupplierId === supplierId)),
    ).length;
    return {
      outstanding: { orders: payables.pending.count, amount: payables.pending.amount },
      paid: { orders: settled.length, amount: settled.reduce((sum, r) => sum + (r.paidAmount ?? 0), 0) },
      performance: {
        orders: orders.length,
        delivered: orders.filter((o) => o.deliveredAt && o.items.some((i) => i.supplierId === supplierId)).length,
        problemOrders,
        problemRate: orders.length ? Math.round((problemOrders / orders.length) * 10_000) / 10_000 : 0,
      },
    };
  }
}
