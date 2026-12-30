import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCatalogGateway } from './catalog-gateway';
import { defaultBrand } from '@niche/core';
import { brand } from './brand';
import { config } from './config';
import { loadMockFetch } from './mock-loader';

afterEach(() => vi.unstubAllEnvs());

describe('config and brand', () => {
  it('reads the validated environment', () => {
    expect(brand).toBe(defaultBrand);
    expect(config).toMatchObject({ appEnv: 'mock', apiBaseUrl: null, siteUrl: 'http://localhost:3000', currency: 'JOD' });
  });
});

describe('mock loader', () => {
  it('returns mock fetch only in the mock environment', async () => {
    expect(await loadMockFetch('ok')).toBeTypeOf('function');
    vi.stubEnv('NEXT_PUBLIC_APP_ENV', 'dev');
    expect(await loadMockFetch('ok')).toBeUndefined();
  });
});

describe('catalog gateway (mock data through the real client)', () => {
  const gateway = createCatalogGateway('en');

  it('loads every home list and the catalog page', async () => {
    expect((await gateway.banners())[0]?.title.en).toBeTruthy();
    expect((await gateway.categories()).length).toBe(8);
    expect((await gateway.bestSellers()).length).toBeGreaterThan(0);
    expect((await gateway.newArrivals()).length).toBeGreaterThan(0);
    expect((await gateway.recommended()).length).toBeGreaterThan(0);
    const page = await gateway.products({ categoryId: 'mock-category-1', page: 1 });
    expect(page.meta.total).toBe(page.items.length);
  });

  it('returns a product, null for 404, and rethrows other errors', async () => {
    expect((await gateway.product('dog-food'))?.slug).toBe('dog-food');
    expect(await gateway.product('missing')).toBeNull();
    vi.stubEnv('MOCK_SCENARIO', 'error');
    await expect(createCatalogGateway('ar').product('dog-food')).rejects.toMatchObject({ code: 'INTERNAL_ERROR' });
  });

  it('uses the real API base URL outside mock', async () => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_APP_ENV', 'dev');
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://api.test');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ success: true, data: [], message: '' }), { headers: { 'content-type': 'application/json' } }));
    const { createCatalogGateway: create } = await import('./catalog-gateway');
    await create('en').categories();
    const firstCall = fetchSpy.mock.calls[0] as unknown as [Request];
    expect(firstCall[0].url).toBe('http://api.test/api/v1/customer/categories');
    fetchSpy.mockRestore();
  });
});
