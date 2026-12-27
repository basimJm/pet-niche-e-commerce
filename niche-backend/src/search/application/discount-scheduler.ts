import type { Product } from '../../products/domain/product.js';

/** Plans an index sync for the moment a product's discount starts and ends. */
export abstract class DiscountScheduler {
  /** Replaces any earlier plan for the product; dates in the past are skipped. */
  abstract schedule(product: Product, now?: Date): Promise<void>;
  abstract clear(productId: string): Promise<void>;
}
