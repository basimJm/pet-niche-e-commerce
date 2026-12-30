import type { StockMovement, StockMovementType } from '../domain/stock-movement.js';

/** Append-only record of every stock change. Written inside the transaction that changes the stock. */
export abstract class StockLedger {
  abstract record(movements: StockMovement[]): Promise<void>;
  abstract listByVariant(variantId: string, limit: number): Promise<StockMovement[]>;
  /** Newest first. */
  abstract search(filter: StockMovementFilter, skip: number, limit: number): Promise<{ items: StockMovement[]; total: number }>;
  abstract listByOrder(orderId: string): Promise<StockMovement[]>;
}

export interface StockMovementFilter {
  variantId?: string;
  productId?: string;
  orderId?: string;
  type?: StockMovementType;
}
