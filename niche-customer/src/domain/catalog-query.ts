import type { ProductQuery } from '../application/ports';

export const SORTS = ['-createdAt', 'price', '-price'] as const;
export type Sort = (typeof SORTS)[number];
export const AVAILABILITIES = ['in_stock', 'out_of_stock'] as const;

export type RawParams = Record<string, string | string[] | undefined>;

/** The filter state of a catalog or search page, as it appears in the URL. Prices are in major units (JOD). */
export interface CatalogFilters {
  sort: Sort;
  availability: (typeof AVAILABILITIES)[number] | null;
  minPrice: string;
  maxPrice: string;
  page: number;
  q: string;
}

const first = (value: string | string[] | undefined): string => (Array.isArray(value) ? (value[0] ?? '') : (value ?? ''));

const decimal = (value: string): string => (/^\d+(\.\d{1,3})?$/.test(value.trim()) ? value.trim() : '');

export function parseFilters(raw: RawParams): CatalogFilters {
  const sort = first(raw.sort) as Sort;
  const availability = first(raw.availability) as (typeof AVAILABILITIES)[number];
  const page = Number.parseInt(first(raw.page), 10);
  return {
    sort: SORTS.includes(sort) ? sort : '-createdAt',
    availability: AVAILABILITIES.includes(availability) ? availability : null,
    minPrice: decimal(first(raw.minPrice)),
    maxPrice: decimal(first(raw.maxPrice)),
    page: Number.isInteger(page) && page > 0 ? page : 1,
    q: first(raw.q).trim(),
  };
}

const toFils = (value: string, filsPerUnit: number): number => Math.round(Number(value) * filsPerUnit);

/** Filters to API query parameters. A reversed price range is swapped rather than rejected. */
export function toProductQuery(filters: CatalogFilters, limit: number, filsPerUnit: number): ProductQuery {
  let min = filters.minPrice ? toFils(filters.minPrice, filsPerUnit) : undefined;
  let max = filters.maxPrice ? toFils(filters.maxPrice, filsPerUnit) : undefined;
  if (min !== undefined && max !== undefined && min > max) [min, max] = [max, min];
  return {
    sort: filters.sort,
    page: filters.page,
    limit,
    ...(filters.availability ? { availability: filters.availability } : {}),
    ...(min !== undefined ? { minPrice: min } : {}),
    ...(max !== undefined ? { maxPrice: max } : {}),
  };
}

/** URL for a page with some filters changed. Changing anything but the page resets to page 1; defaults are omitted. */
export function filterHref(path: string, filters: CatalogFilters, change: Partial<CatalogFilters> = {}): string {
  const next: CatalogFilters = { ...filters, page: 1, ...change };
  const params = new URLSearchParams();
  if (next.q) params.set('q', next.q);
  if (next.sort !== '-createdAt') params.set('sort', next.sort);
  if (next.availability) params.set('availability', next.availability);
  if (next.minPrice) params.set('minPrice', next.minPrice);
  if (next.maxPrice) params.set('maxPrice', next.maxPrice);
  if (next.page > 1) params.set('page', String(next.page));
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

export const hasActiveFilters = (filters: CatalogFilters): boolean => filters.availability !== null || filters.minPrice !== '' || filters.maxPrice !== '';
