import { unwrap, unwrapPage } from '@niche/api-client';
import { ApiError, type Locale } from '@niche/core';
import type { CatalogGateway } from '../application/ports';
import { serverClient } from './http';
import { settings } from './settings';

export { CATALOG_REVALIDATE_SECONDS, CATALOG_TAG } from './http';

const nullOn404 = async <T>(call: Promise<T>): Promise<T | null> => {
  try {
    return await call;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
};

/**
 * Price and stock are always fresh, so everything that carries them (cards, product detail) is never cached.
 * Banners and categories use short tagged revalidation.
 */
export function createCatalogGateway(locale: Locale): CatalogGateway {
  return {
    async banners() {
      return unwrap((await serverClient(locale, 'catalog')).GET('/api/v1/customer/banners'));
    },
    async categories() {
      return unwrap((await serverClient(locale, 'catalog')).GET('/api/v1/customer/categories'));
    },
    async category(idOrSlug) {
      return nullOn404(unwrap((await serverClient(locale, 'catalog')).GET('/api/v1/customer/categories/{idOrSlug}', { params: { path: { idOrSlug } } })));
    },
    async bestSellers() {
      return unwrap((await serverClient(locale, 'fresh')).GET('/api/v1/customer/products/best-sellers'));
    },
    async newArrivals() {
      return (await unwrapPage((await serverClient(locale, 'fresh')).GET('/api/v1/customer/products/new-arrivals', { params: { query: { limit: settings.newArrivalsLimit } } }))).items;
    },
    async recommended() {
      return unwrap((await serverClient(locale, 'fresh')).GET('/api/v1/customer/products/recommended'));
    },
    async products(query) {
      return unwrapPage((await serverClient(locale, 'fresh')).GET('/api/v1/customer/products', { params: { query } }));
    },
    async sitemapProducts(page, limit) {
      return unwrapPage((await serverClient(locale, 'catalog')).GET('/api/v1/customer/sitemap/products', { params: { query: { page, limit } } }));
    },
    async product(idOrSlug) {
      return nullOn404(unwrap((await serverClient(locale, 'fresh')).GET('/api/v1/customer/products/{idOrSlug}', { params: { path: { idOrSlug } } })));
    },
    async related(idOrSlug) {
      return unwrap((await serverClient(locale, 'fresh')).GET('/api/v1/customer/products/{idOrSlug}/related', { params: { path: { idOrSlug } } }));
    },
    async reviews(idOrSlug, query) {
      const { items: data, meta } = await unwrapPage((await serverClient(locale, 'fresh')).GET('/api/v1/customer/products/{idOrSlug}/reviews', { params: { path: { idOrSlug }, query } }));
      return { items: data, meta: { page: meta.page, limit: meta.limit, total: meta.total, totalPages: meta.totalPages }, summary: meta.summary };
    },
  };
}
