import type { Cart } from '../domain/cart.js';

export abstract class CartRepository {
  abstract find(customerId: string): Promise<Cart>;
  /** Inserts the item or sets its quantity; one line per variant. */
  abstract setItem(customerId: string, productId: string, variantId: string, quantity: number): Promise<void>;
  abstract removeItem(customerId: string, variantId: string): Promise<boolean>;
  abstract removeItems(customerId: string, variantIds: string[]): Promise<void>;
  abstract clear(customerId: string): Promise<void>;
}
