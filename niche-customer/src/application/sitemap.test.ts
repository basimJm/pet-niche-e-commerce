import { describe, expect, it, vi } from 'vitest';
import type { CatalogGateway } from './ports';
import { allSitemapProducts } from './sitemap';

const slug = (s: string) => ({ slug: s, updatedAt: '2026-01-01T00:00:00.000Z' });
const gateway = (sitemapProducts: unknown) => ({ sitemapProducts }) as unknown as CatalogGateway;

describe('allSitemapProducts', () => {
  it('reads every page until the last', async () => {
    const read = vi.fn(async (page: number) => ({ items: [slug(`p${page}`)], meta: { page, limit: 1, total: 3, totalPages: 3 } }));
    expect((await allSitemapProducts(gateway(read), 1)).map((p) => p.slug)).toEqual(['p1', 'p2', 'p3']);
    expect(read).toHaveBeenCalledWith(3, 1);
  });

  it('keeps what was read when a page fails', async () => {
    const read = vi.fn(async (page: number) => {
      if (page === 2) throw new Error('down');
      return { items: [slug('a')], meta: { page, limit: 1, total: 2, totalPages: 2 } };
    });
    expect(await allSitemapProducts(gateway(read), 1)).toEqual([slug('a')]);
  });
});
