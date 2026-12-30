import { notFound } from 'next/navigation';
import { PageHeading } from '@/presentation/PageHeading';
import { isLocale } from '@niche/core';
import { StateMessage } from '@niche/ui';
import { translate } from '@/i18n';
import { loadSearch } from '../../../../application/catalog';
import { parseFilters, type RawParams } from '../../../../domain/catalog-query';
import { createSearchResultsGateway } from '../../../../infrastructure/content-gateway';
import { settings } from '../../../../infrastructure/settings';
import { CatalogView } from '../../../../presentation/catalog/CatalogView';
import { ServerError } from '../../../../presentation/states/ServerError';
import { AppLink, ButtonLink } from '@/presentation/links';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<RawParams> };

// Search results are never indexed; only the catalog pages are.
export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  return { title: isLocale(locale) ? translate(locale, 'search.title') : undefined, robots: { index: false, follow: true } };
}

export default async function SearchPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const filters = parseFilters(await searchParams);
  const path = `/${locale}/search`;
  const t = (key: Parameters<typeof translate>[1], p?: Record<string, string | number>) => translate(locale, key, p);

  if (filters.q.length < settings.searchMinLength) {
    return (
      <section className="section">
        <PageHeading title={t('search.title')} />
        <StateMessage kind="empty" title={filters.q ? t('search.tooShort', { min: settings.searchMinLength }) : t('search.enterTerm')} action={<ButtonLink href={`/${locale}/products`}>{t('search.browse')}</ButtonLink>} />
      </section>
    );
  }

  const outcome = await loadSearch(createSearchResultsGateway(locale), filters, settings.searchPageSize, settings.filsPerUnit);
  return (
    <section className="section">
      <PageHeading title={t('search.resultsFor', { q: filters.q })} />
      {outcome.status === 'ok' ? (
        <CatalogView
          locale={locale}
          path={path}
          filters={filters}
          items={outcome.data.items}
          meta={outcome.data.meta}
          empty={
            <StateMessage
              kind="empty"
              title={t('search.noResults', { q: filters.q })}
              action={
                <>
                  {outcome.data.popularSearches.length > 0 ? <p>{t('search.tryPopular')}</p> : null}
                  <ul className="chips">
                    {outcome.data.popularSearches.map((term) => (
                      <li key={term}>
                        <AppLink className="chip" href={`${path}?q=${encodeURIComponent(term)}`}>
                          {term}
                        </AppLink>
                      </li>
                    ))}
                  </ul>
                  <ButtonLink href={`/${locale}/products`}>{t('search.browse')}</ButtonLink>
                </>
              }
            />
          }
        />
      ) : outcome.status === 'unavailable' ? (
        <StateMessage kind="error" title={t('search.unavailable')} action={<><p>{t('search.unavailableText')}</p><ButtonLink variant="primary" href={`/${locale}/products`}>{t('search.browse')}</ButtonLink></>} />
      ) : (
        <ServerError locale={locale} maintenance={outcome.maintenance} retryHref={`${path}?q=${encodeURIComponent(filters.q)}`} />
      )}
    </section>
  );
}
