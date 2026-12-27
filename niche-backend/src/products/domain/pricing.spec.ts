import { describe, expect, it } from 'vitest';
import { isDiscountActive, isInStock, salePrice, totalQuantity } from './pricing.js';
import { discountProblems, publishProblems } from './rules.js';

const now = new Date('2026-06-15T12:00:00Z');

describe('salePrice', () => {
  it('applies a percentage discount in whole fils, rounding half up', () => {
    expect(salePrice({ price: 12500, discount: { type: 'percentage', value: 20 } }, now)).toBe(10000);
    // 999 * 85% = 849.15 -> 849 ; 5 * 90% = 4.5 -> 5 (half up)
    expect(salePrice({ price: 999, discount: { type: 'percentage', value: 15 } }, now)).toBe(849);
    expect(salePrice({ price: 5, discount: { type: 'percentage', value: 10 } }, now)).toBe(5);
    expect(salePrice({ price: 15, discount: { type: 'percentage', value: 10 } }, now)).toBe(14);
  });

  it('applies a fixed discount and never goes below zero', () => {
    expect(salePrice({ price: 12500, discount: { type: 'fixed', value: 2500 } }, now)).toBe(10000);
    expect(salePrice({ price: 1000, discount: { type: 'fixed', value: 5000 } }, now)).toBe(0);
  });

  it('honours the optional start and end dates', () => {
    const discount = {
      type: 'fixed' as const,
      value: 1000,
      startsAt: new Date('2026-06-10T00:00:00Z'),
      endsAt: new Date('2026-06-20T00:00:00Z'),
    };
    expect(salePrice({ price: 5000, discount }, now)).toBe(4000);
    expect(salePrice({ price: 5000, discount }, new Date('2026-06-09T00:00:00Z'))).toBe(5000);
    expect(salePrice({ price: 5000, discount }, new Date('2026-06-20T00:00:00Z'))).toBe(5000);
    expect(isDiscountActive({ type: 'fixed', value: 1 }, now)).toBe(true);
    expect(isDiscountActive(undefined, now)).toBe(false);
  });
});

describe('stock', () => {
  const variants = [{ quantity: 0 }, { quantity: 3 }] as never;
  it('sums variant quantities', () => expect(totalQuantity({ variants })).toBe(3));
  it('is in stock only when active with units left', () => {
    expect(isInStock({ status: 'active', variants })).toBe(true);
    expect(isInStock({ status: 'out_of_stock', variants })).toBe(false);
    expect(isInStock({ status: 'active', variants: [{ quantity: 0 }] as never })).toBe(false);
  });
});

describe('product rules', () => {
  it('rejects invalid discounts', () => {
    expect(discountProblems(1000, { type: 'percentage', value: 100 })).toHaveLength(1);
    expect(discountProblems(1000, { type: 'fixed', value: 1000 })).toHaveLength(1);
    expect(
      discountProblems(1000, { type: 'fixed', value: 10, startsAt: new Date(2), endsAt: new Date(1) }),
    ).toEqual([{ field: 'discount.endsAt', rule: 'min' }]);
    expect(discountProblems(1000, { type: 'percentage', value: 25 })).toEqual([]);
    expect(discountProblems(1000, undefined)).toEqual([]);
  });

  it('lists everything missing before publishing', () => {
    expect(publishProblems({ variants: [], mediaIds: [], price: 100 }).map((p) => p.field)).toEqual([
      'supplierId',
      'variants',
      'mediaIds',
    ]);
    expect(publishProblems({ supplierId: 's', variants: [1], mediaIds: ['m'], price: 100 })).toEqual([]);
  });
});
