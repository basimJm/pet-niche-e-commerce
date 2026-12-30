import { Inject, Injectable } from '@nestjs/common';
import { ProductService } from '../../products/application/product.service.js';
import { Outbox } from '../../shared/application/outbox.js';
import { UNIT_OF_WORK, type UnitOfWork } from '../../shared/application/unit-of-work.js';
import { AppError } from '../../shared/domain/app-error.js';
import { snapshotOf, type Actor, type Order, type TimelineEntry } from '../domain/order.js';
import { newId, type Plan } from '../domain/order-plans.js';
import { customerStatus, nextCustomerRank } from '../domain/order-status.js';
import { OrderRepository } from './order.repository.js';

export const ORDER_STATUS_CHANGED_EVENT = 'order.status_changed';
export const ORDER_CONFIRMED_EVENT = 'order.confirmed';

export interface StatusChangedPayload extends Record<string, unknown> {
  orderId: string;
  entryId: string;
  customerStatus: string;
  notify: boolean;
  kind: string;
}

/**
 * Applies a plan to an order in one transaction: a conditional write on the current state, the
 * stock changes, the timeline entry and the outbox event all commit together or not at all.
 */
@Injectable()
export class OrderWorkflow {
  constructor(
    private readonly repo: OrderRepository,
    private readonly products: ProductService,
    private readonly outbox: Outbox,
    @Inject(UNIT_OF_WORK) private readonly uow: UnitOfWork,
  ) {}

  apply(
    orderId: string,
    actor: Actor,
    build: (order: Order) => Plan,
    options: { customerCancel?: boolean; now?: Date } = {},
  ): Promise<Order> {
    return this.uow.run(async () => {
      const now = options.now ?? new Date();
      const order = await this.repo.findById(orderId);
      if (!order) throw new AppError('RESOURCE_NOT_FOUND');
      const plan = build(order);

      const to = plan.changes.status ?? order.status;
      const rank = plan.changes.customerRank ?? nextCustomerRank(order.customerRank, to);
      const before = customerStatus(order.status, order.customerRank);
      const after = customerStatus(to, rank);
      const entry: TimelineEntry = {
        id: newId(),
        at: now,
        actor,
        kind: plan.kind,
        from: order.status,
        to,
        customerStatus: after,
        reason: plan.reason,
        note: plan.note,
        corrects: plan.corrects,
        undo: plan.kind === 'CORRECTION' ? undefined : { before: snapshotOf(order), stock: plan.stock },
      };

      const updated = await this.repo.update(
        order.id,
        { version: order.version, status: order.status, preparationNotStarted: options.customerCancel },
        { ...plan.changes, customerRank: rank },
        entry,
      );
      if (!updated) throw new AppError(options.customerCancel ? 'ORDER_CANNOT_CANCEL' : 'ORDER_STATE_CHANGED');

      if (plan.stock.length) {
        try {
          await this.products.adjustStock(plan.stock, { orderId: order.id, actor, reason: plan.reason });
        } catch (error) {
          if (plan.kind === 'CORRECTION' && error instanceof AppError && error.code === 'INSUFFICIENT_STOCK') {
            throw new AppError('CORRECTION_NOT_SAFE');
          }
          throw error;
        }
      }

      // Internal steps back leave the customer-facing status alone, so nothing is announced for them.
      const notify = plan.kind === 'CORRECTION' ? Boolean(plan.notifyCustomer) : after !== before;
      if (notify || plan.kind === 'CORRECTION') {
        const payload: StatusChangedPayload = { orderId: order.id, entryId: entry.id, customerStatus: after, notify, kind: plan.kind };
        await this.outbox.append(ORDER_STATUS_CHANGED_EVENT, order.id, payload);
      }
      return updated;
    });
  }
}
