import { notFound } from 'next/navigation';
import { isLocale } from '@niche/core';
import { translate } from '@/i18n';
import { loadCatalogPage } from '../../../../application/catalog';
import { parseFilters, type RawParams } from '../../../../domain/catalog-query';
import { createCatalogGateway } from '../../../../infrastructure/catalog-gateway';
import { config } from '../../../../infrastructure/config';
import { settings } from '../../../../infrastructure/settings';
import { Breadcrumb } from '../../../../presentation/catalog/Breadcrumb';
import { CatalogView } from '../../../../presentation/catalog/CatalogView';
import { alternates, breadcrumbJsonLd, jsonLdScript } from '../../../../presentation/seo';
import { ServerError } from '../../../../presentation/states/ServerError';

type Props = { params: Promise<{ locale: string; slug: string }>; searchParams: Promise<RawParams> };

export async function generateMetadata({ params }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const category = await createCatalogGateway(locale).category(slug).catch(() => null);
  if (!category) return {};
  return { title: category.name[locale], description: category.description?.[locale] ?? undefined, alternates: alternates(config.siteUrl, locale, `/categories/${encodeURIComponent(slug)}`) };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const catalog = createCatalogGateway(locale);
  // An unknown category is a real 404, so there is deliberately no loading.tsx above this route.
  const category = await catalog.category(slug);
  if (!category) notFound();
  const filters = parseFilters(await searchParams);
  const path = `/${locale}/categories/${encodeURIComponent(slug)}`;
  const data = await loadCatalogPage(catalog, filters, { category, limit: settings.catalogPageSize, filsPerUnit: settings.filsPerUnit });
  const crumbs = [
    { name: translate(locale, 'nav.home'), href: `/${locale}` },
    { name: translate(locale, 'nav.shop'), href: `/${locale}/products` },
    { name: category.name[locale] },
  ];

  return (
    <section className="section">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScript(breadcrumbJsonLd(crumbs.map((c) => ({ name: c.name, url: `${config.siteUrl}${c.href ?? path}` })))),
        }}
      />
      <Breadcrumb locale={locale} items={crumbs} />
      <h1 className="section__title">{category.name[locale]}</h1>
      {category.description?.[locale] ? <p className="ui-muted">{category.description[locale]}</p> : null}
      {data.status === 'ok' ? (
        <CatalogView locale={locale} path={path} filters={filters} items={data.data.result.items} meta={data.data.result.meta} categories={data.data.categories} activeCategorySlug={slug} />
      ) : (
        <ServerError locale={locale} maintenance={data.maintenance} retryHref={path} />
      )}
    </section>
  );
}
