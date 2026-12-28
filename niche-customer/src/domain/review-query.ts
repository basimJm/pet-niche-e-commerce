import type { RawParams } from './catalog-query';

export const REVIEW_SORTS = ['-createdAt', '-rating', 'rating'] as const;
export type ReviewSort = (typeof REVIEW_SORTS)[number];

export interface ReviewFilters {
  sort: ReviewSort;
  rating: number | null;
  page: number;
}

const first = (value: string | string[] | undefined): string => (Array.isArray(value) ? (value[0] ?? '') : (value ?? ''));

/** Review list state lives in `rsort`, `rrating` and `rpage` so it never collides with other query parameters. */
export function parseReviewFilters(raw: RawParams): ReviewFilters {
  const sort = first(raw.rsort) as ReviewSort;
  const rating = Number.parseInt(first(raw.rrating), 10);
  const page = Number.parseInt(first(raw.rpage), 10);
  return {
    sort: REVIEW_SORTS.includes(sort) ? sort : '-createdAt',
    rating: rating >= 1 && rating <= 5 ? rating : null,
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

export function reviewHref(path: string, filters: ReviewFilters, change: Partial<ReviewFilters> = {}): string {
  const next = { ...filters, page: 1, ...change };
  const params = new URLSearchParams();
  if (next.sort !== '-createdAt') params.set('rsort', next.sort);
  if (next.rating) params.set('rrating', String(next.rating));
  if (next.page > 1) params.set('rpage', String(next.page));
  const query = params.toString();
  return `${query ? `${path}?${query}` : path}#reviews`;
}
