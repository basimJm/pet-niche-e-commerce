import type { Locale } from '@niche/core';
import { translate } from '@/i18n';
import { AppLink } from '@/presentation/links';

/** Page numbers to show: first, last and a window around the current page; `null` is a gap. */
export function pageWindow(current: number, total: number, radius = 1): (number | null)[] {
  const wanted = new Set([1, total, ...Array.from({ length: radius * 2 + 1 }, (_, i) => current - radius + i)]);
  const pages = [...wanted].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  return pages.flatMap((p, i) => (i > 0 && p - (pages[i - 1] as number) > 1 ? [null, p] : [p]));
}

export function Pagination({ locale, current, total, href }: { locale: Locale; current: number; total: number; href: (page: number) => string }) {
  if (total <= 1) return null;
  return (
    <nav className="pagination" aria-label={translate(locale, 'catalog.pagination')}>
      {current > 1 ? (
        <AppLink className="pagination__step" rel="prev" href={href(current - 1)}>
          {translate(locale, 'catalog.previous')}
        </AppLink>
      ) : null}
      <ol>
        {pageWindow(current, total).map((page, index) =>
          page === null ? (
            <li key={`gap-${index}`} aria-hidden="true">
              …
            </li>
          ) : (
            <li key={page}>
              <AppLink href={href(page)} aria-current={page === current ? 'page' : undefined} aria-label={translate(locale, 'catalog.page', { page, total })}>
                {page}
              </AppLink>
            </li>
          ),
        )}
      </ol>
      {current < total ? (
        <AppLink className="pagination__step" rel="next" href={href(current + 1)}>
          {translate(locale, 'catalog.next')}
        </AppLink>
      ) : null}
    </nav>
  );
}
