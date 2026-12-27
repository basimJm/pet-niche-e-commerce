export const ORDER_STATUSES = [
  'NEW',
  'CONFIRMED',
  'SUPPLIER_ASSIGNED',
  'SUPPLIER_ACCEPTED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'DELIVERY_ASSIGNED',
  'SHIPPED',
  'ON_DELIVERY',
  'DELIVERED',
  'REJECTED',
  'CANCELLED',
  'DELIVERY_FAILED',
  'RETURNED',
  'REFUNDED',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const SUPPLIER_STATUSES = ['ASSIGNED', 'ACCEPTED', 'PREPARING', 'READY', 'DECLINED'] as const;
export type SupplierStatus = (typeof SUPPLIER_STATUSES)[number];

/** The state machine. Anything not listed here is rejected. */
export const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  NEW: ['CONFIRMED', 'REJECTED', 'CANCELLED'],
  CONFIRMED: ['SUPPLIER_ASSIGNED', 'REJECTED', 'CANCELLED'],
  SUPPLIER_ASSIGNED: ['SUPPLIER_ACCEPTED', 'SUPPLIER_ASSIGNED', 'REJECTED', 'CANCELLED'],
  SUPPLIER_ACCEPTED: ['PREPARING', 'SUPPLIER_ASSIGNED', 'CANCELLED'],
  PREPARING: ['READY_FOR_PICKUP', 'SUPPLIER_ASSIGNED', 'CANCELLED'],
  READY_FOR_PICKUP: ['DELIVERY_ASSIGNED', 'SUPPLIER_ASSIGNED', 'CANCELLED'],
  DELIVERY_ASSIGNED: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['ON_DELIVERY', 'DELIVERY_FAILED'],
  ON_DELIVERY: ['DELIVERED', 'DELIVERY_FAILED'],
  DELIVERY_FAILED: ['DELIVERY_ASSIGNED', 'RETURNED'],
  DELIVERED: ['RETURNED', 'REFUNDED'],
  RETURNED: ['REFUNDED'],
  REFUNDED: ['RETURNED'],
  REJECTED: [],
  CANCELLED: [],
};

/** Reached by supplier fulfillment updates (or a supplier switch), never chosen directly. */
const SUPPLIER_DRIVEN: readonly OrderStatus[] = ['SUPPLIER_ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'];

export function canMove(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/** Moves an admin may request through the transition endpoint. */
export function canMoveManually(from: OrderStatus, to: OrderStatus): boolean {
  if (!canMove(from, to) || SUPPLIER_DRIVEN.includes(to)) return false;
  // SUPPLIER_ASSIGNED is entered manually only from CONFIRMED; later it is a supplier switch.
  return to !== 'SUPPLIER_ASSIGNED' || from === 'CONFIRMED';
}

export const FINAL_STATUSES: readonly OrderStatus[] = ['REJECTED', 'CANCELLED'];

/** Statuses a customer may cancel from (before any supplier prepares). */
export const CUSTOMER_CANCELLABLE: readonly OrderStatus[] = ['NEW', 'CONFIRMED', 'SUPPLIER_ASSIGNED', 'SUPPLIER_ACCEPTED'];

/** Statuses in which suppliers are working and may be switched. */
export const SUPPLIER_PHASE: readonly OrderStatus[] = ['SUPPLIER_ASSIGNED', 'SUPPLIER_ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'];

export const SUPPLIER_STEP: Record<Exclude<SupplierStatus, 'DECLINED'>, number> = {
  ASSIGNED: 0,
  ACCEPTED: 1,
  PREPARING: 2,
  READY: 3,
};

/** Order status each supplier step lets the whole order reach. */
export const STATUS_BY_STEP: OrderStatus[] = ['SUPPLIER_ASSIGNED', 'SUPPLIER_ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'];

export const CUSTOMER_LABELS = ['RECEIVED', 'CONFIRMED', 'PREPARING', 'ON_THE_WAY', 'DELIVERED'] as const;

const MAIN_RANK: Partial<Record<OrderStatus, number>> = {
  NEW: 0,
  CONFIRMED: 1,
  SUPPLIER_ASSIGNED: 1,
  SUPPLIER_ACCEPTED: 1,
  PREPARING: 2,
  READY_FOR_PICKUP: 2,
  DELIVERY_ASSIGNED: 2,
  SHIPPED: 3,
  ON_DELIVERY: 3,
  DELIVERED: 4,
};

/** Highest customer-facing step reached; it never goes down because of an internal step back. */
export function nextCustomerRank(previousRank: number, status: OrderStatus): number {
  const rank = MAIN_RANK[status];
  return rank === undefined ? previousRank : Math.max(previousRank, rank);
}

/** What the customer sees: the label of the highest step reached, or the side state itself. */
export function customerStatus(status: OrderStatus, rank: number): string {
  return MAIN_RANK[status] === undefined ? status : CUSTOMER_LABELS[rank]!;
}
