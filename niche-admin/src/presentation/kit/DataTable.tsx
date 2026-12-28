'use client';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '@niche/ui';
import type { MessageKey } from '@/i18n';
import { initialQuery, nextSort, sortDirection, toParams, type ListQuery } from '../../domain/query';
import type { Option } from '../../domain/form';
import { ui } from '../../infrastructure/config';
import { useGateway, useLocale } from '../context';
import { useAsync } from './useAsync';
import { EmptyState, ErrorState, LoadingState } from './states';
import type { ListResult } from '../../application/ports';

export interface Column<T> {
  key: string;
  header: MessageKey;
  /** API sort key; makes the header a sort button. */
  sort?: string;
  render: (row: T) => ReactNode;
}

export interface FilterSpec {
  name: string;
  label: MessageKey;
  options: Option[];
  /** Free text applied on submit instead of a select. */
  text?: boolean;
}

type Meta = ListResult<unknown>['meta'];

export function Pagination({ meta, onPage }: { meta: Meta; onPage: (page: number) => void }) {
  const { t, number } = useLocale();
  const from = meta.total === 0 ? 0 : (meta.page - 1) * meta.limit + 1;
  const to = Math.min(meta.page * meta.limit, meta.total);
  return (
    <nav className="pagination" aria-label={t('admin.common.pageOf', { page: number(meta.page), pages: number(Math.max(meta.totalPages, 1)) })}>
      <span>{t('admin.common.range', { from: number(from), to: number(to), total: number(meta.total) })}</span>
      <div>
        <Button disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>
          {t('admin.common.previous')}
        </Button>
        <Button disabled={meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)}>
          {t('admin.common.next')}
        </Button>
      </div>
    </nav>
  );
}

export interface DataTableProps<T> {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  sort: string | null;
  onSort: (key: string) => void;
  actions?: (row: T) => ReactNode;
  caption: string;
  busy?: boolean;
}

/** Presentational table: sortable headers with `aria-sort`, a focusable scroll region, row actions in the last cell. */
export function DataTable<T>({ rows, columns, rowKey, sort, onSort, actions, caption, busy = false }: DataTableProps<T>) {
  const { t } = useLocale();
  return (
    <div className="table-wrap" role="region" tabIndex={0} aria-label={`${caption} (${t('admin.common.tableScroll')})`} aria-busy={busy}>
      <table className="table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col" aria-sort={column.sort ? sortDirection(sort, column.sort) : undefined}>
                {column.sort ? (
                  <button type="button" className="link-button" aria-label={t('admin.common.sortBy', { column: t(column.header) })} onClick={() => onSort(column.sort as string)}>
                    {t(column.header)}
                    <span aria-hidden="true">{sortDirection(sort, column.sort) === 'ascending' ? ' ▲' : sortDirection(sort, column.sort) === 'descending' ? ' ▼' : ''}</span>
                  </button>
                ) : (
                  t(column.header)
                )}
              </th>
            ))}
            {actions ? <th scope="col">{t('admin.common.actions')}</th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((column) => (
                <td key={column.key}>{column.render(row)}</td>
              ))}
              {actions ? <td className="table__actions">{actions(row)}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export interface DataListProps<T, M extends object = object> {
  path: string;
  columns: Column<T>[];
  rowKey: (row: T) => string;
  caption: string;
  sort?: string;
  /** Show a search box that sends `search`. */
  searchable?: boolean;
  filters?: FilterSpec[];
  actions?: (row: T, reload: () => void) => ReactNode;
  /** Extra fixed query values (e.g. customerId). */
  fixed?: Record<string, string>;
  /** Change this number to reload from outside (after a create). */
  version?: number;
  onLoaded?: (page: ListResult<T, M>) => void;
  emptyAction?: ReactNode;
}

/** Server-side paginated, sorted and filtered list: the query lives in state and every change reloads from the API. */
export function DataList<T, M extends object = object>({ path, columns, rowKey, caption, sort, searchable = false, filters = [], actions, fixed, version = 0, onLoaded, emptyAction }: DataListProps<T, M>) {
  const { t } = useLocale();
  const gateway = useGateway();
  const [query, setQuery] = useState<ListQuery>(() => initialQuery(sort ?? null, fixed ?? {}));
  const params = toParams({ ...query, limit: ui.pageSize, filters: { ...query.filters, ...fixed } });
  const state = useAsync(async () => {
    const result = await gateway.list<T, M>(path, params);
    onLoaded?.(result);
    return result;
  }, [path, JSON.stringify(params), version]);

  const setFilter = (name: string, value: string) => setQuery((q) => ({ ...q, page: 1, filters: { ...q.filters, [name]: value } }));
  const [texts, setTexts] = useState<Record<string, string>>({});
  const hasText = filters.some((filter) => filter.text);
  const onSearch = (event: FormEvent) => {
    event.preventDefault();
    setQuery((q) => ({
      ...q,
      page: 1,
      filters: { ...q.filters, ...Object.fromEntries(Object.entries(texts).map(([name, value]) => [name, value.trim()])) },
    }));
  };
  const toolbar =
    searchable || filters.length > 0 ? (
      <form className="toolbar" role="search" onSubmit={onSearch}>
        {searchable ? (
          <label className="toolbar__search">
            <span className="sr-only">{t('admin.common.search')}</span>
            <input type="search" value={texts.search ?? ''} placeholder={t('admin.common.searchPlaceholder')} onChange={(event) => setTexts((current) => ({ ...current, search: event.target.value }))} />
          </label>
        ) : null}
        {filters.map((filter) => (
          <label key={filter.name} className="toolbar__filter">
            <span>{t(filter.label)}</span>
            {filter.text ? (
              <input type="text" value={texts[filter.name] ?? ''} onChange={(event) => setTexts((current) => ({ ...current, [filter.name]: event.target.value }))} />
            ) : (
            <select value={query.filters[filter.name] ?? ''} onChange={(event) => setFilter(filter.name, event.target.value)}>
              <option value="">{t('admin.common.all')}</option>
              {filter.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            )}
          </label>
        ))}
        {searchable || hasText ? <Button type="submit">{t('admin.common.search')}</Button> : null}
      </form>
    ) : null;

  let body: ReactNode;
  if (state.data === undefined) body = state.status === 'error' ? <ErrorState error={state.error} onRetry={state.reload} /> : <LoadingState />;
  else if (state.data.items.length === 0 && state.status !== 'loading') body = <EmptyState action={emptyAction} />;
  else
    body = (
      <>
        {state.status === 'error' ? <ErrorState error={state.error} onRetry={state.reload} /> : null}
        <DataTable
          rows={state.data.items}
          columns={columns}
          rowKey={rowKey}
          sort={query.sort}
          onSort={(key) => setQuery((q) => ({ ...q, page: 1, sort: nextSort(q.sort, key) }))}
          actions={actions ? (row) => actions(row, state.reload) : undefined}
          caption={caption}
          busy={state.status === 'loading'}
        />
        <Pagination meta={state.data.meta} onPage={(page) => setQuery((q) => ({ ...q, page }))} />
      </>
    );
  return (
    <section className="list" aria-label={caption}>
      {toolbar}
      {body}
    </section>
  );
}
