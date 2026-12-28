export interface ListQuery {
  page: number;
  limit: number;
  sort: string | null;
  filters: Record<string, string>;
}

export const DEFAULT_LIMIT = 20;

export const initialQuery = (sort: string | null = null, filters: Record<string, string> = {}): ListQuery => ({ page: 1, limit: DEFAULT_LIMIT, sort, filters });

/** Query-string object for the API: empty filters are dropped. */
export function toParams(query: ListQuery): Record<string, string | number> {
  const params: Record<string, string | number> = { page: query.page, limit: query.limit };
  if (query.sort) params.sort = query.sort;
  for (const [key, value] of Object.entries(query.filters)) if (value !== '') params[key] = value;
  return params;
}

/** Click on a sortable column header: ascending, then descending, then ascending again. */
export const nextSort = (current: string | null, key: string): string => (current === key ? `-${key}` : key);

export const sortDirection = (current: string | null, key: string): 'ascending' | 'descending' | 'none' => {
  if (current === key) return 'ascending';
  return current === `-${key}` ? 'descending' : 'none';
};
