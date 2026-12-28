/** Accepts 0791234567, 791234567, +962791234567 and 00962791234567; returns +962791234567 or null. */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/[\s-]/g, '').replace(/^\+/, '').replace(/^00/, '');
  const match = /^(?:962|0)?(7\d{8})$/.exec(digits);
  return match ? `+962${match[1]}` : null;
}
