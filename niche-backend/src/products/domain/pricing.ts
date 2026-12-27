import type { Discount, Product } from './product.js';

export function isDiscountActive(discount: Discount | undefined, now: Date): boolean {
  if (!discount) return false;
  if (discount.startsAt && discount.startsAt > now) return false;
  if (discount.endsAt && discount.endsAt <= now) return false;
  return true;
}

/**
 * Sale price in fils. Percentages round half up, so the Mongo aggregation used for
 * price filtering (floor((price * (100 - p) + 50) / 100)) always agrees with this function.
 */
export function salePrice(product: Pick<Product, 'price' | 'discount'>, now: Date): number {
  const { price, discount } = product;
  if (!discount || !isDiscountActive(discount, now)) return price;
  if (discount.type === 'percentage') {
    return Math.floor((price * (100 - discount.value) + 50) / 100);
  }
  return Math.max(0, price - discount.value);
}

export function totalQuantity(product: Pick<Product, 'variants'>): number {
  return product.variants.reduce((sum, variant) => sum + variant.quantity, 0);
}

/** Purchasable now: published as active and at least one unit left. */
export function isInStock(product: Pick<Product, 'status' | 'variants'>): boolean {
  return product.status === 'active' && totalQuantity(product) > 0;
}
