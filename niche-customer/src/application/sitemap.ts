import type { SitemapProduct } from '../domain/types';
import type { CatalogGateway } from './ports';

/** Walks every page of the sitemap endpoint; a failure keeps what was read so far. */
export async function allSitemapProducts(catalog: CatalogGateway, pageSize: number): Promise<SitemapProduct[]> {
  const slugs: SitemapProduct[] = [];
  try {
    for (let page = 1; ; page++) {
      const result = await catalog.sitemapProducts(page, pageSize);
      slugs.push(...result.items);
      if (page >= result.meta.totalPages) break;
    }
  } catch {
    // A partial sitemap beats a failing one.
  }
  return slugs;
}
