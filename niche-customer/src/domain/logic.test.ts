import { describe, expect, it } from 'vitest';
import { filterHref, hasActiveFilters, parseFilters, toProductQuery } from './catalog-query';
import { parseMarkdown, safeHref } from './markdown';
import { isProblemStatus, trackSteps } from './order';
import { normalizePhone } from './phone';
import { defaultVariant, filledStars, galleryFor, quantityOptions, variantLabel } from './product';
import { parseReviewFilters, reviewHref } from './review-query';
import { safeNext, switchLocalePath } from './safe-path';
import type { Product } from './types';

describe('catalog query', () => {
  it('parses URL parameters with safe defaults', () => {
    expect(parseFilters({})).toEqual({ sort: '-createdAt', availability: null, minPrice: '', maxPrice: '', page: 1, q: '' });
    expect(parseFilters({ sort: ['price', 'x'], availability: 'in_stock', minPrice: '1.5', maxPrice: 'abc', page: '3', q: ' dog ' })).toEqual({
      sort: 'price', availability: 'in_stock', minPrice: '1.5', maxPrice: '', page: 3, q: 'dog',
    });
    expect(parseFilters({ sort: [], availability: 'x', page: '-2' })).toMatchObject({ sort: '-createdAt', availability: null, page: 1 });
  });

  it('builds API queries, converting JOD to fils and swapping a reversed range', () => {
    expect(toProductQuery(parseFilters({}), 12, 1000)).toEqual({ sort: '-createdAt', page: 1, limit: 12 });
    expect(toProductQuery(parseFilters({ availability: 'out_of_stock', minPrice: '2', maxPrice: '10.5' }), 12, 1000)).toMatchObject({ availability: 'out_of_stock', minPrice: 2000, maxPrice: 10500 });
    expect(toProductQuery(parseFilters({ minPrice: '9', maxPrice: '3' }), 12, 1000)).toMatchObject({ minPrice: 3000, maxPrice: 9000 });
    expect(toProductQuery(parseFilters({ maxPrice: '3' }), 12, 1000)).toEqual({ sort: '-createdAt', page: 1, limit: 12, maxPrice: 3000 });
  });

  it('builds hrefs without defaults and resets the page on change', () => {
    const filters = parseFilters({ q: 'x', sort: '-price', availability: 'in_stock', minPrice: '1', maxPrice: '2', page: '4' });
    expect(filterHref('/p', filters)).toBe('/p?q=x&sort=-price&availability=in_stock&minPrice=1&maxPrice=2');
    expect(filterHref('/p', filters, { page: 5 })).toContain('page=5');
    expect(filterHref('/p', parseFilters({}))).toBe('/p');
    expect(hasActiveFilters(parseFilters({}))).toBe(false);
    expect(hasActiveFilters(parseFilters({ minPrice: '1' }))).toBe(true);
    expect(hasActiveFilters(parseFilters({ maxPrice: '1' }))).toBe(true);
    expect(hasActiveFilters(parseFilters({ availability: 'in_stock' }))).toBe(true);
  });
});

describe('review query', () => {
  it('parses and builds review list state', () => {
    expect(parseReviewFilters({})).toEqual({ sort: '-createdAt', rating: null, page: 1 });
    const filters = parseReviewFilters({ rsort: ['-rating'], rrating: '4', rpage: '2' });
    expect(filters).toEqual({ sort: '-rating', rating: 4, page: 2 });
    expect(parseReviewFilters({ rsort: [], rrating: '9', rpage: '0' })).toEqual({ sort: '-createdAt', rating: null, page: 1 });
    expect(reviewHref('/p', filters)).toBe('/p?rsort=-rating&rrating=4#reviews');
    expect(reviewHref('/p', filters, { page: 2 })).toBe('/p?rsort=-rating&rrating=4&rpage=2#reviews');
    expect(reviewHref('/p', filters, { rating: null })).toBe('/p?rsort=-rating#reviews');
    expect(reviewHref('/p', parseReviewFilters({}))).toBe('/p#reviews');
  });
});

describe('product helpers', () => {
  const variant = (over = {}) => ({ id: 'v', sku: null, color: null, size: null, inStock: true, images: [], ...over }) as Product['variants'][number];
  const product = { images: [{ id: 'p' }], variants: [variant({ id: 'a', inStock: false }), variant({ id: 'b' })] } as unknown as Product;

  it('labels, defaults and galleries', () => {
    expect(variantLabel(variant({ color: { name: { ar: 'بني', en: 'Brown' } }, size: 'M' }), 'en')).toBe('Brown · M');
    expect(variantLabel(variant(), 'en')).toBe('');
    expect(defaultVariant(product)?.id).toBe('b');
    expect(defaultVariant({ ...product, variants: [] } as unknown as Product)).toBeNull();
    expect(galleryFor(product, null)).toEqual([{ id: 'p' }]);
    expect(galleryFor(product, variant())).toEqual([{ id: 'p' }]);
    expect(galleryFor(product, variant({ images: [{ id: 'own' }] }))).toEqual([{ id: 'own' }]);
  });

  it('rounds stars and lists quantities', () => {
    expect([filledStars(-1), filledStars(3.6), filledStars(9)]).toEqual([0, 4, 5]);
    expect(quantityOptions(3)).toEqual([1, 2, 3]);
    expect(quantityOptions(0)).toEqual([1]);
  });
});

describe('phone and paths', () => {
  it.each(['0791234567', '791234567', '+962791234567', '00962 79-123 4567'])('normalizes %s', (input) => {
    expect(normalizePhone(input)).toBe('+962791234567');
  });
  it.each(['', '12345', '0691234567'])('rejects %j', (input) => expect(normalizePhone(input)).toBeNull());

  it('guards the post-login destination and switches locale', () => {
    expect(safeNext('/cart', '/')).toBe('/cart');
    expect(safeNext('//evil.com', '/')).toBe('/');
    expect(switchLocalePath('/ar/products?x=1', 'en')).toBe('/en/products?x=1');
    expect(switchLocalePath('/ar', 'en')).toBe('/en');
    expect(switchLocalePath('/archive', 'en')).toBe('/en/archive');
  });
});

describe('order tracking', () => {
  it('marks steps done, current and upcoming', () => {
    expect(trackSteps('PREPARING')?.map((s) => s.state)).toEqual(['done', 'done', 'current', 'upcoming', 'upcoming']);
    expect(trackSteps('DELIVERED')?.map((s) => s.state)).toEqual(['done', 'done', 'done', 'done', 'done']);
    expect(trackSteps('CANCELLED')).toBeNull();
    expect(isProblemStatus('CANCELLED')).toBe(true);
    expect(isProblemStatus('RECEIVED')).toBe(false);
  });
});

describe('markdown', () => {
  it.each([
    ['https://a.com/x', 'https://a.com/x'], ['mailto:a@b.c', 'mailto:a@b.c'], ['tel:+962', 'tel:+962'], ['/ar/products', '/ar/products'], ['#top', '#top'], ['?a=1', '?a=1'], ['page', 'page'],
    ['javascript:alert(1)', null], ['JaVa\tScRiPt:alert(1)', null], ['data:text/html,x', null], ['//evil.com', null], ['\\\\evil.com', null], ['', null], ['vbscript:x', null],
  ])('safeHref(%j)', (input, expected) => expect(safeHref(input)).toBe(expected));

  it('parses blocks', () => {
    const blocks = parseMarkdown('# Title\r\n\r\nLine one\nline two\n\n- a\n- b\n1. x\n2) y\n\n> quote\n\n---\n\n###### deep\n\n- tail');
    expect(blocks.map((b) => b.type)).toEqual(['heading', 'paragraph', 'list', 'list', 'quote', 'rule', 'heading', 'list']);
    expect(blocks[0]).toMatchObject({ level: 2 });
    expect(blocks[6]).toMatchObject({ level: 4 });
    expect(blocks[1]).toMatchObject({ children: [{ type: 'text', text: 'Line one' }, { type: 'br' }, { type: 'text', text: 'line two' }] });
    expect(blocks[3]).toMatchObject({ ordered: true });
    expect(parseMarkdown('para\n- item\ntext after')).toHaveLength(3);
  });

  it('parses inline formatting and links', () => {
    const [block] = parseMarkdown('**b** __b2__ *i* _i2_ `c` [ok](https://a.com "t") [bad](javascript:alert(1)) ![alt](x.png)');
    const kinds = (block as { children: { type: string }[] }).children.map((c) => c.type);
    expect(kinds).toEqual(['strong', 'text', 'strong', 'text', 'em', 'text', 'em', 'text', 'code', 'text', 'link', 'text', 'text', 'text', 'text']);
  });

  it('never lets raw HTML through', () => {
    const text = JSON.stringify(parseMarkdown('<script>alert(1)</script>Hello <b onclick="x">bold</b> <img src=x onerror=y> a < b <iframe src=evil'));
    expect(text).not.toMatch(/script|onclick|onerror|iframe|<b/i);
    expect(text).toContain('Hello');
  });
});
