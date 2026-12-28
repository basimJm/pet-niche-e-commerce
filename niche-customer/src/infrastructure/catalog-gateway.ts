import { createClient, createTransport, unwrap, unwrapPage } from '@niche/api-client';
import type { CustomerPaths } from '@niche/api-client';
import { ApiError, type Locale } from '@niche/core';
import type { CatalogGateway } from '../application/ports';
import { config } from './config';
import { loadMockFetch } from './mock-loader';

const MOCK_BASE_URL = 'http://mock.local';

/** Structural catalog data changes rarely: short, tagged revalidation. */
export const CATALOG_REVALIDATE_SECONDS = 60;
export const CATALOG_TAG = 'catalog';

type Cache = 'catalog' | 'fresh';

async function clientFor(locale: Locale, cache: Cache) {
  const scenario = (process.env.MOCK_SCENARIO ?? 'ok') as 'ok' | 'empty' | 'error' | 'slow';
  const fetchImpl = await loadMockFetch(scenario);
  const transport = createTransport({
    baseUrl: config.apiBaseUrl ?? MOCK_BASE_URL,
    timeoutMs: config.requestTimeoutMs,
    getLocale: () => locale,
    ...(fetchImpl ? { fetchImpl } : {}),
    init: cache === 'fresh' ? { cache: 'no-store' } : ({ next: { revalidate: CATALOG_REVALIDATE_SECONDS, tags: [CATALOG_TAG] } } as RequestInit),
  });
  return createClient<CustomerPaths>({ baseUrl: config.apiBaseUrl ?? MOCK_BASE_URL, fetch: transport });
}

/**
 * Price and stock are always fresh, so everything that carries them (cards, product detail) is never cached.
 * Banners and categories use short tagged revalidation.
 */
export function createCatalogGateway(locale: Locale): CatalogGateway {
  return {
    async banners() {
      return unwrap((await clientFor(locale, 'catalog')).GET('/api/v1/customer/banners'));
    },
    async categories() {
      return unwrap((await clientFor(locale, 'catalog')).GET('/api/v1/customer/categories'));
    },
    async bestSellers() {
      return unwrap((await clientFor(locale, 'fresh')).GET('/api/v1/customer/products/best-sellers'));
    },
    async newArrivals() {
      return unwrap((await clientFor(locale, 'fresh')).GET('/api/v1/customer/products/new-arrivals'));
    },
    async recommended() {
      return unwrap((await clientFor(locale, 'fresh')).GET('/api/v1/customer/products/recommended'));
    },
    async products(query) {
      return unwrapPage((await clientFor(locale, 'fresh')).GET('/api/v1/customer/products', { params: { query } }));
    },
    async product(idOrSlug) {
      try {
        return await unwrap((await clientFor(locale, 'fresh')).GET('/api/v1/customer/products/{idOrSlug}', // The backend OpenAPI does not declare this path parameter yet (backend gap B-01), so the type is widened here.
          { params: { path: { idOrSlug } } as never }));
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
  };
}
