import type { Locale } from '@niche/core';
import { StateMessage } from '@niche/ui';
import { translate } from '@/i18n';
import { filterHref, hasActiveFilters, SORTS, type CatalogFilters, type Sort } from '../../domain/catalog-query';
import type { Category, PageMeta, ProductCard } from '../../domain/types';
import { ProductGrid } from '../sections';
import { Pagination } from './Pagination';
import { AppLink, ButtonLink } from '@/presentation/links';

const SORT_LABEL: Record<Sort, 'catalog.sortNewest' | 'catalog.sortPriceAsc' | 'catalog.sortPriceDesc'> = {
  '-createdAt': 'catalog.sortNewest',
  price: 'catalog.sortPriceAsc',
  '-price': 'catalog.sortPriceDesc',
};

interface Props {
  locale: Locale;
  /** Path without query, locale included. */
  path: string;
  filters: CatalogFilters;
  items: ProductCard[];
  meta: PageMeta;
  categories?: Category[];
  activeCategorySlug?: string;
  /** Rendered instead of the empty message when nothing matches (search shows popular terms here). */
  empty?: React.ReactNode;
}

/** Filters, sort and pagination as plain links and a GET form: it works without JavaScript and is server rendered. */
export function CatalogView({ locale, path, filters, items, meta, categories = [], activeCategorySlug, empty }: Props) {
  const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) => translate(locale, key, params);
  return (
    <>
      {categories.length > 0 ? (
        <nav className="chips" aria-label={t('catalog.categories')}>
          <AppLink className="chip" href={`/${locale}/products`} aria-current={activeCategorySlug ? undefined : 'page'}>
            {t('catalog.all')}
          </AppLink>
          {categories.map((category) => (
            <AppLink key={category.id} className="chip" href={`/${locale}/categories/${encodeURIComponent(category.slug)}`} aria-current={category.slug === activeCategorySlug ? 'page' : undefined}>
              {category.name[locale]}
            </AppLink>
          ))}
        </nav>
      ) : null}

      <div className="toolbar">
        <p className="toolbar__count" role="status">
          {t('catalog.results', { count: meta.total })}
        </p>
        <nav className="chips" aria-label={t('catalog.sort')}>
          {SORTS.map((sort) => (
            <AppLink key={sort} className="chip" href={filterHref(path, filters, { sort })} aria-current={filters.sort === sort ? 'true' : undefined}>
              {t(SORT_LABEL[sort])}
            </AppLink>
          ))}
        </nav>
        <details className="filters" open={hasActiveFilters(filters)}>
          <summary>{t('catalog.filters')}</summary>
          <form method="get" action={path} className="filters__form">
            {filters.q ? <input type="hidden" name="q" value={filters.q} /> : null}
            {filters.sort !== '-createdAt' ? <input type="hidden" name="sort" value={filters.sort} /> : null}
            <label>
              {t('catalog.availability')}
              <select name="availability" defaultValue={filters.availability ?? ''}>
                <option value="">{t('catalog.all')}</option>
                <option value="in_stock">{t('catalog.inStockOnly')}</option>
                <option value="out_of_stock">{t('catalog.outOfStock')}</option>
              </select>
            </label>
            <label>
              {t('catalog.minPrice')}
              <input name="minPrice" inputMode="decimal" defaultValue={filters.minPrice} dir="ltr" />
            </label>
            <label>
              {t('catalog.maxPrice')}
              <input name="maxPrice" inputMode="decimal" defaultValue={filters.maxPrice} dir="ltr" />
            </label>
            <button type="submit" className="ui-button" data-variant="primary">
              {t('catalog.apply')}
            </button>
            {hasActiveFilters(filters) ? (
              <AppLink className="ui-button" href={filterHref(path, { ...filters, availability: null, minPrice: '', maxPrice: '' })}>
                {t('catalog.clear')}
              </AppLink>
            ) : null}
          </form>
        </details>
      </div>

      {items.length > 0 ? (
        <ProductGrid products={items} locale={locale} />
      ) : (
        (empty ?? (
          <StateMessage
            kind="empty"
            title={t('catalog.emptyTitle')}
            action={
              <>
                <p>{t('catalog.emptyText')}</p>
                {hasActiveFilters(filters) ? <ButtonLink href={filterHref(path, { ...filters, availability: null, minPrice: '', maxPrice: '' })}>{t('catalog.clear')}</ButtonLink> : null}
              </>
            }
          />
        ))
      )}
      <Pagination locale={locale} current={meta.page} total={meta.totalPages} href={(page) => filterHref(path, filters, { page })} />
    </>
  );
}
