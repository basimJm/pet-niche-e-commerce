import type { ErrorDetail } from '../../shared/domain/app-error.js';
import type { Discount } from './product.js';

/** Returns validation problems for a discount against the product price (empty when valid). */
export function discountProblems(price: number, discount: Discount | undefined): ErrorDetail[] {
  if (!discount) return [];
  const problems: ErrorDetail[] = [];
  if (discount.type === 'percentage' && (discount.value < 1 || discount.value > 99)) {
    problems.push({ field: 'discount.value', rule: 'max' });
  }
  if (discount.type === 'fixed' && (discount.value < 1 || discount.value >= price)) {
    problems.push({ field: 'discount.value', rule: 'max' });
  }
  if (discount.startsAt && discount.endsAt && discount.endsAt <= discount.startsAt) {
    problems.push({ field: 'discount.endsAt', rule: 'min' });
  }
  return problems;
}

/** What is still missing before the product may be active or out_of_stock. */
export function publishProblems(
  product: { supplierId?: string; variants: unknown[]; mediaIds: string[]; price: number },
): ErrorDetail[] {
  const problems: ErrorDetail[] = [];
  if (!product.supplierId) problems.push({ field: 'supplierId', rule: 'isDefined' });
  if (product.variants.length === 0) problems.push({ field: 'variants', rule: 'arrayMinSize' });
  if (product.mediaIds.length === 0) problems.push({ field: 'mediaIds', rule: 'arrayMinSize' });
  if (product.price <= 0) problems.push({ field: 'price', rule: 'min' });
  return problems;
}
