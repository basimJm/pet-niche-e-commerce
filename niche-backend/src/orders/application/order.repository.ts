import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import type { Order, OrderSnapshot, ReturnKind, TimelineEntry } from '../domain/order.js';
import type { OrderStatus } from '../domain/order-status.js';

export type NewOrder = Omit<Order, 'id' | 'createdAt' | 'updatedAt'>;

export interface OrderFilter {
  customerId?: string;
  statuses?: OrderStatus[];
  /** Matches the start of the order number. */
  search?: string;
  from?: Date;
  to?: Date;
  supplierId?: string;
  returnKind?: ReturnKind;
}

/** The change only applies when the order still looks like this. */
export interface OrderGuard {
  version: number;
  status: OrderStatus;
  /** Customer cancel: refuse when preparation has started meanwhile. */
  preparationNotStarted?: boolean;
}

export abstract class OrderRepository {
  abstract nextNumber(): Promise<string>;
  abstract create(order: NewOrder): Promise<Order>;
  abstract findById(id: string): Promise<Order | null>;
  /** Looks an order up by id or by its order number. */
  abstract findByIdOrNumber(idOrNumber: string, customerId?: string): Promise<Order | null>;
  abstract list(filter: OrderFilter, page: PageRequest, sort: SortSpec[]): Promise<{ items: Order[]; total: number }>;
  /**
   * Conditional update: one atomic write that applies only while `guard` still matches, bumps the
   * version and appends the timeline entry. Null means someone else changed the order first.
   */
  abstract update(
    id: string,
    guard: OrderGuard,
    changes: Partial<OrderSnapshot>,
    entry: TimelineEntry,
  ): Promise<Order | null>;
  abstract setNotes(id: string, notes: string): Promise<Order | null>;

  // Read models for finance and the dashboard.
  /** Orders delivered in [from, to) or with a failed delivery attempt that ended in it. */
  abstract findForFinance(range: { from: Date; to: Date }): Promise<Order[]>;
  /** Orders that were delivered at some point, optionally touching one supplier or one delivery company. */
  /** Orders with a delivered shipment or a failed delivery attempt, optionally of one company. */
  /** Of the given customers, those who received a delivered order containing the product (the "verified buyer" badge). */
  abstract deliveredBuyerIds(productId: string, customerIds: string[]): Promise<Set<string>>;
  /** Units of each ordered product in orders delivered at or after `since`, biggest first (ties by product id). */
  abstract deliveredQuantities(since: Date, limit: number): Promise<{ productId: string; quantity: number }[]>;
  /** Every product the customer ever ordered, whatever the order status. */
  abstract orderedProductIds(customerId: string): Promise<string[]>;
  abstract findWithShipments(filter: { companyId?: string }): Promise<Order[]>;
  abstract findDelivered(filter: { supplierId?: string; companyId?: string }): Promise<Order[]>;
  /** Every order that involves the supplier (assigned, or an item switched away from it). */
  abstract findBySupplier(supplierId: string): Promise<Order[]>;
  /** Status and creation time of the orders created in [from, to). */
  abstract listCreated(range: { from: Date; to: Date }): Promise<{ createdAt: Date; status: OrderStatus }[]>;
  abstract countByDeliveryCompany(companyId: string): Promise<number>;
  abstract countBySupplier(supplierId: string): Promise<number>;
}

export interface IdempotencyRecord {
  requestHash: string;
  orderId: string;
}

export abstract class IdempotencyStore {
  abstract find(customerId: string, key: string): Promise<IdempotencyRecord | null>;
  abstract save(customerId: string, key: string, record: IdempotencyRecord, expiresAt: Date): Promise<void>;
}

/** Read-only view of the delivery companies owned by phase 7. */
export abstract class DeliveryCompanyDirectory {
  abstract exists(id: string): Promise<boolean>;
}
