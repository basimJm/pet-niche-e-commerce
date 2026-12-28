import type { PlaceOrderInput } from '../domain/types';

export const checkoutTotal = (subtotal: number, deliveryFee: number): number => subtotal + deliveryFee;

/**
 * One Idempotency-Key per distinct order attempt: retrying the same request (a dropped connection, a double click)
 * reuses the key so the backend never creates two orders; any change to what is ordered gets a fresh key.
 */
export function createIdempotencyKeys(generate: () => string) {
  let lastPayload: string | null = null;
  let lastKey: string | null = null;
  return {
    keyFor(input: PlaceOrderInput): string {
      const payload = JSON.stringify(input);
      if (payload !== lastPayload || lastKey === null) {
        lastPayload = payload;
        lastKey = generate();
      }
      return lastKey;
    },
    /** Called after a definitive answer (placed, or refused for a reason the customer must act on). */
    reset(): void {
      lastPayload = null;
      lastKey = null;
    },
  };
}

export interface BuyNowParams {
  productId: string;
  variantId: string;
  quantity: number;
}

/** Reads `?buyNow=1&productId&variantId&quantity`; anything malformed means a normal cart checkout. */
export function parseBuyNow(raw: Record<string, string | string[] | undefined>): BuyNowParams | null {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const quantity = Number.parseInt(one(raw.quantity) ?? '', 10);
  const productId = one(raw.productId);
  const variantId = one(raw.variantId);
  if (one(raw.buyNow) !== '1' || !productId || !variantId || !Number.isInteger(quantity) || quantity < 1) return null;
  return { productId, variantId, quantity };
}
