import type { MetadataRoute } from 'next';
import { LOCALES } from '@niche/core';
import { allSitemapProducts } from '../application/sitemap';
import { config } from '../infrastructure/config';
import { createCatalogGateway } from '../infrastructure/catalog-gateway';
import { createContentGateway } from '../infrastructure/content-gateway';
import { settings } from '../infrastructure/settings';

/** Public, indexable URLs. A failing source is skipped so the sitemap itself never errors. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [];
  for (const locale of LOCALES) {
    const catalog = createCatalogGateway(locale);
    const [categories, products, pages] = await Promise.all([
      catalog.categories().catch(() => []),
      allSitemapProducts(catalog, settings.sitemapPageSize),
      createContentGateway(locale).pages().catch(() => []),
    ]);
    const paths = [
      { path: '', changeFrequency: 'daily' as const },
      { path: '/products', changeFrequency: 'daily' as const },
      ...categories.map((c) => ({ path: `/categories/${encodeURIComponent(c.slug)}`, changeFrequency: 'weekly' as const })),
      ...products.map((p) => ({ path: `/products/${encodeURIComponent(p.slug)}`, changeFrequency: 'weekly' as const })),
      ...pages.map((p) => ({ path: `/pages/${encodeURIComponent(p.slug)}`, changeFrequency: 'monthly' as const })),
    ];
    for (const { path, changeFrequency } of paths) {
      entries.push({
        url: `${config.siteUrl}/${locale}${path}`,
        changeFrequency,
        alternates: { languages: Object.fromEntries(LOCALES.map((l) => [l, `${config.siteUrl}/${l}${path}`])) },
      });
    }
  }
  return entries;
}
