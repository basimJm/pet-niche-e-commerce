import type { StockMovement } from '../domain/stock-movement.js';

/** Append-only record of every stock change. Written inside the transaction that changes the stock. */
export abstract class StockLedger {
  abstract record(movements: StockMovement[]): Promise<void>;
  abstract listByVariant(variantId: string, limit: number): Promise<StockMovement[]>;
  abstract listByOrder(orderId: string): Promise<StockMovement[]>;
}
