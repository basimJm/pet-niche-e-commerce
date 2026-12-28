import { ApiError, NetworkError } from '@niche/core';
import { describe, expect, it, vi } from 'vitest';
import { parseFilters } from '../domain/catalog-query';
import type { PlaceOrderInput } from '../domain/types';
import { loadCatalogPage, loadSearch } from './catalog';
import { checkoutTotal, createIdempotencyKeys, parseBuyNow } from './checkout';
import { errorMessage, isApiError, isNotFound, isUnauthorized, isUnavailable } from './errors';
import { loaded } from './load';
import type { CatalogGateway, SearchResultsGateway } from './ports';
import { isNewVersion } from './version';

const apiError = (status: number, code: string) => new ApiError(code, 'm', status, [], undefined);

describe('errors', () => {
  it('maps thrown values to customer sentences in both languages', () => {
    expect(errorMessage('en', apiError(400, 'OTP_INVALID'))).toBe('That code is not right');
    expect(errorMessage('ar', apiError(400, 'OTP_INVALID'))).not.toBe('That code is not right');
    expect(errorMessage('en', apiError(429, 'SOMETHING'))).toMatch(/Too many/);
    expect(errorMessage('en', apiError(500, 'SOMETHING'))).toBe(errorMessage('en', new Error('x')));
    expect(errorMessage('en', new NetworkError('offline'))).toMatch(/reach the server/);
  });

  it('classifies errors', () => {
    expect(isApiError(apiError(400, 'A'), 'A')).toBe(true);
    expect(isApiError(apiError(400, 'A'), 'B')).toBe(false);
    expect(isApiError(new Error('A'), 'A')).toBe(false);
    expect([isUnavailable(apiError(503, 'X')), isNotFound(apiError(404, 'X')), isUnauthorized(apiError(401, 'X'))]).toEqual([true, true, true]);
    expect([isUnavailable(new Error()), isNotFound(apiError(500, 'X')), isUnauthorized(apiError(500, 'X'))]).toEqual([false, false, false]);
  });

  it('turns a failed load into data', async () => {
    expect(await loaded(Promise.resolve(1))).toEqual({ status: 'ok', data: 1 });
    expect(await loaded(Promise.reject(apiError(503, 'X')))).toEqual({ status: 'error', maintenance: true });
    expect(await loaded(Promise.reject(new Error('x')))).toEqual({ status: 'error', maintenance: false });
  });
});

describe('catalog loading', () => {
  const filters = parseFilters({});
  const options = { limit: 12, filsPerUnit: 1000 };

  it('keeps the list when categories fail and passes the category id', async () => {
    const products = vi.fn().mockResolvedValue({ items: [], meta: {} });
    const gateway = { categories: vi.fn().mockRejectedValue(new Error('x')), products } as unknown as CatalogGateway;
    const result = await loadCatalogPage(gateway, filters, { ...options, category: { id: 'c1' } as never });
    expect(result).toMatchObject({ status: 'ok', data: { categories: [] } });
    expect(products).toHaveBeenCalledWith(expect.objectContaining({ categoryId: 'c1' }));
    await loadCatalogPage(gateway, filters, options);
    expect(products.mock.calls[1]?.[0]).not.toHaveProperty('categoryId');
  });

  it('reports a failed list', async () => {
    const gateway = { categories: vi.fn().mockResolvedValue([]), products: vi.fn().mockRejectedValue(apiError(503, 'X')) } as unknown as CatalogGateway;
    expect(await loadCatalogPage(gateway, filters, options)).toEqual({ status: 'error', maintenance: true });
  });

  it('treats a search outage as its own state', async () => {
    const search = vi.fn();
    const gateway = { search } as unknown as SearchResultsGateway;
    search.mockResolvedValueOnce({ items: [] });
    expect(await loadSearch(gateway, parseFilters({ q: 'x' }), 12, 1000)).toMatchObject({ status: 'ok' });
    expect(search).toHaveBeenCalledWith(expect.objectContaining({ q: 'x' }));
    search.mockRejectedValueOnce(apiError(503, 'SEARCH_UNAVAILABLE'));
    expect(await loadSearch(gateway, filters, 12, 1000)).toEqual({ status: 'unavailable' });
    search.mockRejectedValueOnce(apiError(503, 'OTHER'));
    expect(await loadSearch(gateway, filters, 12, 1000)).toEqual({ status: 'error', maintenance: true });
    search.mockRejectedValueOnce(new Error('x'));
    expect(await loadSearch(gateway, filters, 12, 1000)).toEqual({ status: 'error', maintenance: false });
  });
});

describe('checkout', () => {
  const input = (addressId: string): PlaceOrderInput => ({ addressId, expectedTotal: 1 });

  it('adds the delivery fee', () => expect(checkoutTotal(5000, 2000)).toBe(7000));

  it('reuses the idempotency key for the same payload only', () => {
    let n = 0;
    const keys = createIdempotencyKeys(() => `k${++n}`);
    expect(keys.keyFor(input('a'))).toBe('k1');
    expect(keys.keyFor(input('a'))).toBe('k1');
    expect(keys.keyFor(input('b'))).toBe('k2');
    keys.reset();
    expect(keys.keyFor(input('b'))).toBe('k3');
  });

  it('parses buy-now links strictly', () => {
    expect(parseBuyNow({ buyNow: '1', productId: 'p', variantId: 'v', quantity: '2' })).toEqual({ productId: 'p', variantId: 'v', quantity: 2 });
    expect(parseBuyNow({ buyNow: ['1'], productId: ['p'], variantId: ['v'], quantity: ['2'] })).not.toBeNull();
    expect(parseBuyNow({ buyNow: '1', productId: 'p', variantId: 'v', quantity: '0' })).toBeNull();
    expect(parseBuyNow({ buyNow: '1', productId: 'p', variantId: 'v' })).toBeNull();
    expect(parseBuyNow({ buyNow: '1', productId: 'p', quantity: '1' })).toBeNull();
    expect(parseBuyNow({ productId: 'p', variantId: 'v', quantity: '1' })).toBeNull();
  });
});

describe('deployment detection', () => {
  it('only a different non-empty build id counts', () => {
    expect(isNewVersion('a', { buildId: 'b' })).toBe(true);
    expect(isNewVersion('a', { buildId: 'a' })).toBe(false);
    expect(isNewVersion('a', { buildId: '' })).toBe(false);
    expect(isNewVersion('a', { buildId: 3 })).toBe(false);
    expect(isNewVersion('a', {})).toBe(false);
    expect(isNewVersion('a', null)).toBe(false);
    expect(isNewVersion('a', 'x')).toBe(false);
  });
});
