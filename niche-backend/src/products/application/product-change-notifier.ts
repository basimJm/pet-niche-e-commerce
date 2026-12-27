export const PRODUCT_CHANGED_EVENT = 'product.changed';

/**
 * Records that a product changed in a way customers can see (content, price, discount, status,
 * category, stock, rating). Call it inside the same unit of work as the data change: the record
 * commits or rolls back with it, so search is told about every committed change and only those.
 * Implementations must throw if the record cannot be written.
 */
export abstract class ProductChangeNotifier {
  abstract productChanged(productId: string): Promise<void>;
}
