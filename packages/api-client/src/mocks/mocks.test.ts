import { describe, expect, it } from 'vitest';
import { MOCK_MARKER, createMockFetch } from './index';

const get = async (scenario: Parameters<typeof createMockFetch>[0], path: string) => {
  const response = await createMockFetch(scenario)(`http://mock/api/v1${path}`);
  return { status: response.status, body: (await response.json()) as { success: boolean; data: unknown; meta?: unknown; error?: { code: string } } };
};

describe('mock adapter', () => {
  it('serves every home endpoint in the ok scenario', async () => {
    for (const path of ['/customer/banners', '/customer/categories', '/customer/products/new-arrivals', '/customer/products/best-sellers', '/customer/products/recommended']) {
      const { status, body } = await get('ok', path);
      expect([status, (body.data as unknown[]).length > 0]).toEqual([200, true]);
    }
    expect((await get('ok', '/health')).body.data).toEqual({ status: 'ok', uptimeSeconds: 1 });
  });

  it('filters the catalog by category and paginates', async () => {
    const all = await get('ok', '/customer/products');
    const dogs = await get('ok', '/customer/products?categoryId=mock-category-1');
    expect((dogs.body.data as unknown[]).length).toBeLessThan((all.body.data as unknown[]).length);
    expect(all.body.meta).toMatchObject({ page: 1, total: 8 });
  });

  it('returns empty lists in the empty scenario', async () => {
    expect((await get('empty', '/customer/products')).body.meta).toMatchObject({ total: 0, totalPages: 0 });
    expect((await get('empty', '/customer/banners')).body.data).toEqual([]);
    expect((await get('empty', '/customer/categories')).body.data).toEqual([]);
    expect((await get('empty', '/customer/products/best-sellers')).body.data).toEqual([]);
  });

  it('fails in the error scenario except for health', async () => {
    expect((await get('error', '/customer/banners')).body.error?.code).toBe('INTERNAL_ERROR');
    expect((await get('error', '/health')).status).toBe(200);
  });

  it('delays in the slow scenario', async () => {
    const started = Date.now();
    expect((await get('slow', '/health')).status).toBe(200);
    expect(Date.now() - started).toBeGreaterThanOrEqual(1400);
  });

  it('returns product detail, out-of-stock detail, 404 and unknown routes', async () => {
    const detail = await get('ok', '/customer/products/dog-food');
    expect(detail.body.data).toMatchObject({ slug: 'dog-food', inStock: true, onSale: true });
    expect((await get('ok', '/customer/products/cat-toy')).body.data).toMatchObject({ status: 'out_of_stock', discount: null });
    expect((await get('ok', '/customer/products/nope')).status).toBe(404);
    expect((await get('ok', '/customer/unknown')).body.error?.code).toBe('ROUTE_NOT_FOUND');
    expect(MOCK_MARKER).toBeTruthy();
  });

  it('defaults to the ok scenario', async () => {
    expect((await createMockFetch()('http://mock/api/v1/health')).status).toBe(200);
  });
});
