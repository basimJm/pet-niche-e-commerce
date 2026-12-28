'use client';

import { Button } from '@niche/ui';
import { translate } from '@/i18n';
import type { PageMeta } from '../domain/types';
import { useLocale } from './providers/AppProviders';

/** Previous/next for client-loaded lists (private pages keep the page in state, not in the URL). */
export function Pager({ meta, onPage }: { meta: PageMeta; onPage: (page: number) => void }) {
  const locale = useLocale();
  if (meta.totalPages <= 1) return null;
  return (
    <nav className="pagination" aria-label={translate(locale, 'catalog.pagination')}>
      <Button disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>{translate(locale, 'catalog.previous')}</Button>
      <span>{translate(locale, 'catalog.page', { page: meta.page, total: meta.totalPages })}</span>
      <Button disabled={meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)}>{translate(locale, 'catalog.next')}</Button>
    </nav>
  );
}
