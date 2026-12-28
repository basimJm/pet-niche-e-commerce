import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { thumbUrl } from './media';
import { buildDiscount, discountValues, moveId, withKeywords, withoutDiscountFields } from './product';
import { getPath, setPath, toBody, toValues, validateForm, validateValue, type FieldSpec } from './form';
import { moneyInput, parseMoney } from './money';
import { renderMarkdown, safeUrl } from './markdown';
import { canEditShipment, canRefund, canSwitchSupplier, FLOW, nextSupplierStep, ORDER_STATUSES } from './order-flow';
import { initialQuery, nextSort, sortDirection, toParams } from './query';
import { rangeIsValid, recentRange } from './range';

describe('paths', () => {
  it('reads and writes dotted paths without mutating', () => {
    const source = { a: { b: 1 } };
    expect(getPath(source, 'a.b')).toBe(1);
    expect(getPath(source, 'a.x.y')).toBeUndefined();
    const next = setPath(source, 'a.c', 2);
    expect(next).toEqual({ a: { b: 1, c: 2 } });
    expect(source).toEqual({ a: { b: 1 } });
    expect(setPath({}, 'x.y', 3)).toEqual({ x: { y: 3 } });
    expect(setPath({}, 'x', 3)).toEqual({ x: 3 });
  });
});

describe('validateValue', () => {
  it('checks required, length and bounds', () => {
    expect(validateValue('  ', { required: true })).toBe('required');
    expect(validateValue(undefined, { required: true })).toBe('required');
    expect(validateValue(false, { required: true })).toBeNull();
    expect(validateValue('', {})).toBeNull();
    expect(validateValue('abc', { maxLength: 2 })).toBe('maxLength');
    expect(validateValue('1', { min: 2 })).toBe('min');
    expect(validateValue('9', { max: 5 })).toBe('max');
    expect(validateValue('3', { min: 1, max: 5 })).toBeNull();
    expect(validateValue('x')).toBeNull();
  });
});

const FIELDS: FieldSpec[] = [
  { name: 'name', kind: 'localized', label: 'admin.common.name', rule: { required: true } },
  { name: 'slug', kind: 'text', label: 'admin.common.name', createOnly: true },
  { name: 'price', kind: 'money', label: 'admin.common.total' },
  { name: 'order', kind: 'number', label: 'admin.common.total' },
  { name: 'tags', kind: 'tags', label: 'admin.common.name' },
  { name: 'on', kind: 'checkbox', label: 'admin.common.active' },
  { name: 'when', kind: 'datetime', label: 'admin.common.date' },
];

describe('form values and body', () => {
  it('turns a row into form values and back', () => {
    const values = toValues(FIELDS, { name: { ar: 'أ', en: 'A' }, price: 12500, order: 3, tags: ['x', 'y'], on: true, when: '2025-01-02T03:04:05.000Z' }, 3);
    expect(values).toMatchObject({ name: { ar: 'أ', en: 'A' }, slug: '', price: '12.500', order: '3', tags: 'x, y', on: true, when: '2025-01-02T03:04' });
    const body = toBody(FIELDS, { ...values, slug: 'new', tags: 'a, ,b', when: '2025-01-02T03:04' }, 'create');
    expect(body).toMatchObject({ name: { ar: 'أ', en: 'A' }, slug: 'new', price: 12500, order: 3, tags: ['a', 'b'], on: true });
    expect(typeof body.when).toBe('string');
  });

  it('starts empty for a new row, omits empty optionals on create and sends null on update', () => {
    const empty = toValues(FIELDS, null, 3);
    expect(empty).toMatchObject({ name: { ar: '', en: '' }, price: '', on: false });
    expect(toBody(FIELDS, empty, 'create')).toEqual({ on: false });
    expect(toBody(FIELDS, empty, 'update')).toEqual({ name: null, price: null, order: null, tags: null, on: false, when: null });
    expect(toValues([{ name: 'n', kind: 'text', label: 'admin.common.name' }], { n: null }, 3)).toEqual({ n: '' });
  });

  it('validates localized fields per language', () => {
    expect(validateForm(FIELDS, toValues(FIELDS, null, 3))).toEqual({ 'name.ar': 'required', 'name.en': 'required' });
    expect(validateForm(FIELDS, toValues(FIELDS, { name: { ar: 'a', en: 'b' } }, 3))).toEqual({});
  });
});

describe('money', () => {
  it('converts between decimals and integer fils', () => {
    expect(parseMoney('12.5')).toBe(12500);
    expect(parseMoney('0.001')).toBe(1);
    expect(parseMoney('')).toBeNull();
    expect(parseMoney('abc')).toBeNull();
    expect(moneyInput(12500, 3)).toBe('12.500');
  });
});

describe('query', () => {
  it('builds API params without empty filters', () => {
    expect(toParams({ ...initialQuery('-createdAt', { status: 'NEW', search: '' }), page: 2 })).toEqual({ page: 2, limit: 20, sort: '-createdAt', status: 'NEW' });
    expect(toParams(initialQuery())).toEqual({ page: 1, limit: 20 });
  });

  it('cycles sorting', () => {
    expect(nextSort(null, 'name')).toBe('name');
    expect(nextSort('name', 'name')).toBe('-name');
    expect(nextSort('-name', 'name')).toBe('name');
    expect(sortDirection('name', 'name')).toBe('ascending');
    expect(sortDirection('-name', 'name')).toBe('descending');
    expect(sortDirection(null, 'name')).toBe('none');
  });
});

describe('range', () => {
  it('ends today and validates order', () => {
    expect(recentRange(new Date('2025-03-10T12:00:00Z'), 30)).toEqual({ from: '2025-02-09', to: '2025-03-10' });
    expect(rangeIsValid({ from: '2025-01-01', to: '2025-01-01' })).toBe(true);
    expect(rangeIsValid({ from: '2025-01-02', to: '2025-01-01' })).toBe(false);
    expect(rangeIsValid({ from: '', to: '2025-01-01' })).toBe(false);
  });
});

describe('markdown', () => {
  it('keeps only safe links', () => {
    expect(safeUrl(' https://a.test ')).toBe('https://a.test');
    expect(safeUrl('/x')).toBe('/x');
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('data:text/html,x')).toBeNull();
  });

  it('renders blocks and inline marks as elements, never raw HTML', () => {
    const source = '# Title\n\nHello **bold** and *it* and `code` and [ok](https://a.test) and [bad](javascript:x) <script>alert(1)</script>\n\n- one\n- two\n\nline1\nline2';
    const { container } = render(<div>{renderMarkdown(source)}</div>);
    expect(container.querySelector('h2')?.textContent).toBe('Title');
    expect(container.querySelector('strong')?.textContent).toBe('bold');
    expect(container.querySelector('em')?.textContent).toBe('it');
    expect(container.querySelector('code')?.textContent).toBe('code');
    expect(container.querySelectorAll('a')).toHaveLength(1);
    expect(container.querySelector('a')?.getAttribute('rel')).toContain('noopener');
    expect(container.querySelector('script')).toBeNull();
    expect(container.textContent).toContain('<script>alert(1)</script>');
    expect(container.querySelectorAll('li')).toHaveLength(2);
    expect(container.querySelectorAll('p')[1]?.textContent).toBe('line1 line2');
  });

  it('handles stray markers as text', () => {
    const { container } = render(<div>{renderMarkdown('a ** b\r\n\r\n****')}</div>);
    expect(container.textContent).toContain('a ** b');
  });
});

describe('order flow', () => {
  it('lists the actions per status and ends at terminal statuses', () => {
    expect(ORDER_STATUSES).toHaveLength(15);
    expect(FLOW.NEW.map((a) => a.to)).toEqual(['CONFIRMED', 'REJECTED', 'CANCELLED']);
    expect(FLOW.CANCELLED).toEqual([]);
    expect(FLOW.READY_FOR_PICKUP[0]?.requires).toEqual(['companyAndCost']);
  });

  it('knows the supplier steps and what can change', () => {
    expect(nextSupplierStep('ASSIGNED')).toBe('ACCEPTED');
    expect(nextSupplierStep('ACCEPTED')).toBe('PREPARING');
    expect(nextSupplierStep('PREPARING')).toBe('READY');
    expect(nextSupplierStep('READY')).toBeNull();
    expect(nextSupplierStep(null)).toBeNull();
    expect(canSwitchSupplier('PREPARING')).toBe(true);
    expect(canSwitchSupplier('NEW')).toBe(false);
    expect(canRefund('DELIVERED')).toBe(true);
    expect(canRefund('NEW')).toBe(false);
    expect(canEditShipment('SHIPPED')).toBe(true);
    expect(canEditShipment('NEW')).toBe(false);
  });
});

describe('thumbUrl', () => {
  it('returns the thumbnail of images only', () => {
    expect(thumbUrl(null)).toBeNull();
    expect(thumbUrl({ id: 'v', kind: 'video', url: 'u' })).toBeNull();
    expect(thumbUrl({ id: 'i', kind: 'image', urls: { thumb: 't' } })).toBe('t');
    expect(thumbUrl({ id: 'i', kind: 'image' })).toBeNull();
  });

  it('treats a non-empty list as present for required rules', () => {
    expect(validateValue([], { required: true })).toBe('required');
    expect(validateValue(['a'], { required: true })).toBeNull();
  });
});

describe('product helpers', () => {
  it('flattens and rebuilds discounts', () => {
    expect(discountValues(null, 3)).toEqual({ discountType: '', discountValue: '', discountStartsAt: '', discountEndsAt: '' });
    expect(discountValues(undefined, 3).discountType).toBe('');
    expect(discountValues({ type: 'fixed', value: 1500, startsAt: null, endsAt: '2026-01-02T10:00' }, 3)).toMatchObject({ discountType: 'fixed', discountValue: '1.500', discountEndsAt: '2026-01-02T10:00' });
    expect(discountValues({ type: 'percentage', value: 15, startsAt: null, endsAt: null }, 3).discountValue).toBe('15');
    expect(buildDiscount({ discountType: '' })).toEqual({ ok: true, discount: null });
    expect(buildDiscount({})).toEqual({ ok: true, discount: null });
    expect(buildDiscount({ discountType: 'percentage', discountValue: '15' })).toEqual({ ok: true, discount: { type: 'percentage', value: 15 } });
    expect(buildDiscount({ discountType: 'fixed', discountValue: '1.5', discountStartsAt: '2026-01-01T00:00', discountEndsAt: '2026-02-01T00:00' })).toMatchObject({ ok: true, discount: { type: 'fixed', value: 1500, startsAt: expect.any(String), endsAt: expect.any(String) } });
    for (const bad of [{ discountType: 'percentage' }, { discountType: 'percentage', discountValue: '100' }, { discountType: 'percentage', discountValue: '1.5' }, { discountType: 'percentage', discountValue: 'x' }, { discountType: 'fixed', discountValue: '' }, { discountType: 'fixed', discountValue: '0' }]) {
      expect(buildDiscount(bad)).toEqual({ ok: false, field: 'discountValue' });
    }
  });

  it('cleans bodies and moves gallery ids', () => {
    expect(withoutDiscountFields({ a: 1, discountType: 'x', discountValue: 'y', discountStartsAt: '', discountEndsAt: '' })).toEqual({ a: 1 });
    expect(withKeywords({})).toEqual({ seo: { keywords: { ar: [], en: [] } } });
    expect(withKeywords({ seo: { title: 't', keywords: { ar: ['a'] } } })).toEqual({ seo: { title: 't', keywords: { ar: ['a'], en: [] } } });
    expect(moveId(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveId(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b']);
    expect(moveId(['a', 'b'], 'a', -1)).toEqual(['a', 'b']);
    expect(moveId(['a', 'b'], 'b', 1)).toEqual(['a', 'b']);
    expect(moveId(['a'], 'zz', 1)).toEqual(['a']);
  });
});
