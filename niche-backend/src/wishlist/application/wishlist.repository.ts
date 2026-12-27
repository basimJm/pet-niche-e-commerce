export abstract class WishlistRepository {
  /** Idempotent: adding a product that is already there changes nothing. */
  abstract add(customerId: string, productId: string): Promise<void>;
  abstract remove(customerId: string, productId: string): Promise<boolean>;
  /** Product ids, most recently added first. */
  abstract list(customerId: string, skip: number, limit: number): Promise<{ ids: string[]; total: number }>;
  abstract allProductIds(customerId: string): Promise<string[]>;
}
