import { getPath, type Values } from './form';
import { moneyInput, parseMoney } from './money';

/** The discount is edited as four flat fields; the API wants one nested object (or null to remove it). */
export const DISCOUNT_FIELDS = ['discountType', 'discountValue', 'discountStartsAt', 'discountEndsAt'] as const;

export interface DiscountRow {
  type: 'percentage' | 'fixed';
  value: number;
  startsAt: string | null;
  endsAt: string | null;
}

/** Flat form values for a product's discount (empty strings when there is none). */
export function discountValues(discount: DiscountRow | null | undefined, fractionDigits: number): Values {
  if (!discount) return { discountType: '', discountValue: '', discountStartsAt: '', discountEndsAt: '' };
  return {
    discountType: discount.type,
    discountValue: discount.type === 'fixed' ? moneyInput(discount.value, fractionDigits) : String(discount.value),
    discountStartsAt: discount.startsAt ?? '',
    discountEndsAt: discount.endsAt ?? '',
  };
}

export type DiscountResult = { ok: true; discount: Values | null } | { ok: false; field: 'discountValue' };

const PERCENT_MAX = 99;

/** Nested discount from the flat fields: null when none is chosen, a failure when the value is unusable. */
export function buildDiscount(values: Values): DiscountResult {
  const type = String(getPath(values, 'discountType') ?? '');
  if (!type) return { ok: true, discount: null };
  const raw = String(getPath(values, 'discountValue') ?? '').trim();
  const value = type === 'fixed' ? parseMoney(raw) : raw === '' ? null : Number(raw);
  const valid = value !== null && Number.isFinite(value) && value > 0 && (type === 'fixed' || (Number.isInteger(value) && value <= PERCENT_MAX));
  if (!valid) return { ok: false, field: 'discountValue' };
  const discount: Values = { type, value };
  const startsAt = String(getPath(values, 'discountStartsAt') ?? '');
  const endsAt = String(getPath(values, 'discountEndsAt') ?? '');
  if (startsAt) discount.startsAt = new Date(startsAt).toISOString();
  if (endsAt) discount.endsAt = new Date(endsAt).toISOString();
  return { ok: true, discount };
}

/** Removes the flat discount keys from a request body. */
export function withoutDiscountFields(body: Values): Values {
  const copy = { ...body };
  for (const key of DISCOUNT_FIELDS) delete copy[key];
  return copy;
}

/** Keywords are required by the API even when empty. */
export function withKeywords(body: Values): Values {
  const seo = (body.seo ?? {}) as Values;
  const keywords = (seo.keywords ?? {}) as Values;
  return { ...body, seo: { ...seo, keywords: { ar: keywords.ar ?? [], en: keywords.en ?? [] } } };
}

/** Moves an id one place in the gallery (negative: earlier); other positions stay put. */
export function moveId(ids: string[], id: string, delta: -1 | 1): string[] {
  const from = ids.indexOf(id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= ids.length) return ids;
  const next = [...ids];
  next.splice(from, 1);
  next.splice(to, 0, id);
  return next;
}
