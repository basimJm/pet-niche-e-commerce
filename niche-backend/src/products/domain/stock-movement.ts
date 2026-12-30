export type StockMovementType =
  /** Order confirmed: available -> reserved. */
  | 'reserve'
  /** Order cancelled/rejected/returned before delivery: reserved -> available. */
  | 'release'
  /** Delivered: the reservation is used up. */
  | 'consume'
  /** Reservation dropped without restocking (cancel/return with "do not restock"). */
  | 'writeoff'
  /** Returned after delivery with restock chosen: back to available. */
  | 'restock'
  /** A status correction put an earlier movement back. */
  | 'correction'
  /** The admin edited the available quantity. */
  | 'admin_adjust';

export interface StockActor {
  type: 'customer' | 'admin' | 'system';
  id?: string;
}

/** One row of the stock ledger; every change of a variant's available/reserved quantity writes one. */
export interface StockMovement {
  /** Set once stored. */
  id?: string;
  type: StockMovementType;
  productId: string;
  variantId: string;
  orderId?: string;
  itemId?: string;
  /** Units moved (always positive). */
  quantity: number;
  availableDelta: number;
  reservedDelta: number;
  availableBefore: number;
  availableAfter: number;
  reservedBefore: number;
  reservedAfter: number;
  actor: StockActor;
  reason?: string;
  at: Date;
}

export const STOCK_MOVEMENT_TYPES = ['reserve', 'release', 'consume', 'writeoff', 'restock', 'correction', 'admin_adjust'] as const satisfies readonly StockMovementType[];
