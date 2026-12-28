import type { Page } from '@niche/api-client';
import { toProductQuery, type CatalogFilters } from '../domain/catalog-query';
import type { Category, ProductCard } from '../domain/types';
import type { CatalogGateway, SearchResultsGateway, SearchResults } from './ports';
import { loaded, type Loaded } from './load';
import { isApiError, isUnavailable } from './errors';

export interface CatalogPageData {
  categories: Category[];
  result: Page<ProductCard[]>;
}

/** Categories are navigation only: if they fail, the product list still renders. */
export async function loadCatalogPage(
  catalog: CatalogGateway,
  filters: CatalogFilters,
  options: { category?: Category; limit: number; filsPerUnit: number },
): Promise<Loaded<CatalogPageData>> {
  const query = { ...toProductQuery(filters, options.limit, options.filsPerUnit), ...(options.category ? { categoryId: options.category.id } : {}) };
  const [categories, result] = await Promise.all([catalog.categories().catch(() => []), loaded(catalog.products(query))]);
  return result.status === 'ok' ? { status: 'ok', data: { categories, result: result.data } } : result;
}

export type SearchOutcome = { status: 'ok'; data: SearchResults } | { status: 'unavailable' } | { status: 'error'; maintenance: boolean };

/** A search outage (503 SEARCH_UNAVAILABLE) is not an error page: the customer is pointed to browsing instead. */
export async function loadSearch(gateway: SearchResultsGateway, filters: CatalogFilters, limit: number, filsPerUnit: number): Promise<SearchOutcome> {
  try {
    return { status: 'ok', data: await gateway.search({ ...toProductQuery(filters, limit, filsPerUnit), q: filters.q }) };
  } catch (error) {
    if (isApiError(error, 'SEARCH_UNAVAILABLE')) return { status: 'unavailable' };
    return { status: 'error', maintenance: isUnavailable(error) };
  }
}
