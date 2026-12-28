import { describe, expect, it, vi } from 'vitest';
import type { CatalogGateway } from './ports';
import { loadHomePage } from './home';

const gateway = (overrides: Partial<CatalogGateway>): CatalogGateway => ({
  banners: vi.fn().mockResolvedValue([{ id: 'b' }]),
  categories: vi.fn().mockResolvedValue([]),
  bestSellers: vi.fn().mockRejectedValue(new Error('down')),
  newArrivals: vi.fn().mockResolvedValue([{ id: 'p' }]),
  recommended: vi.fn().mockResolvedValue([]),
  products: vi.fn(),
  product: vi.fn(),
  ...overrides,
} as unknown as CatalogGateway);

describe('loadHomePage', () => {
  it('isolates each section: ok, empty and error', async () => {
    const home = await loadHomePage(gateway({}));
    expect(home.banners).toEqual({ status: 'ok', data: [{ id: 'b' }] });
    expect(home.categories).toEqual({ status: 'empty' });
    expect(home.bestSellers).toEqual({ status: 'error' });
    expect(home.newArrivals.status).toBe('ok');
    expect(home.recommended.status).toBe('empty');
  });
});
