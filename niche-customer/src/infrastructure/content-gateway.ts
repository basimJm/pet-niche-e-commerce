import { unwrap } from '@niche/api-client';
import { ApiError, type Locale } from '@niche/core';
import type { ContentGateway, SearchResultsGateway } from '../application/ports';
import { withMeta } from './envelope';
import { serverClient } from './http';

/** Static pages change rarely: short tagged revalidation. */
export function createContentGateway(locale: Locale): ContentGateway {
  return {
    async pages() {
      return unwrap((await serverClient(locale, 'catalog')).GET('/api/v1/customer/pages'));
    },
    async page(slug) {
      try {
        return await unwrap((await serverClient(locale, 'catalog')).GET('/api/v1/customer/pages/{slug}', { params: { path: { slug } } }));
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
  };
}

/** Search results carry price and stock: never cached. */
export function createSearchResultsGateway(locale: Locale): SearchResultsGateway {
  return {
    async search({ q, ...rest }) {
      const { data, meta } = await withMeta((await serverClient(locale, 'fresh')).GET('/api/v1/customer/search', { params: { query: { q, ...rest } } }));
      return { items: data, meta: { page: meta.page, limit: meta.limit, total: meta.total, totalPages: meta.totalPages }, popularSearches: (meta as { popularSearches?: string[] }).popularSearches ?? [] };
    },
  };
}
