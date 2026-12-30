import { notFound } from 'next/navigation';
import { PageHeading } from '@/presentation/PageHeading';
import { isLocale } from '@niche/core';
import { translate } from '@/i18n';
import { loadCatalogPage } from '../../../../application/catalog';
import { parseFilters, type RawParams } from '../../../../domain/catalog-query';
import { createCatalogGateway } from '../../../../infrastructure/catalog-gateway';
import { config } from '../../../../infrastructure/config';
import { settings } from '../../../../infrastructure/settings';
import { CatalogView } from '../../../../presentation/catalog/CatalogView';
import { ServerError } from '../../../../presentation/states/ServerError';
import { alternates } from '../../../../presentation/seo';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<RawParams> };

export async function generateMetadata({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const filters = parseFilters(await searchParams);
  return {
    title: translate(locale, 'catalog.title'),
    alternates: alternates(config.siteUrl, locale, '/products'),
    // Filtered and sorted variants duplicate the main list.
    ...(filters.page > 1 || filters.availability || filters.minPrice || filters.maxPrice || filters.sort !== '-createdAt' ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function CatalogPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const filters = parseFilters(await searchParams);
  const path = `/${locale}/products`;
  const data = await loadCatalogPage(createCatalogGateway(locale), filters, { limit: settings.catalogPageSize, filsPerUnit: settings.filsPerUnit });

  return (
    <section className="section">
      <PageHeading title={translate(locale, 'catalog.title')} />
      {data.status === 'ok' ? (
        <CatalogView locale={locale} path={path} filters={filters} items={data.data.result.items} meta={data.data.result.meta} categories={data.data.categories} />
      ) : (
        <ServerError locale={locale} maintenance={data.maintenance} retryHref={path} />
      )}
    </section>
  );
}
