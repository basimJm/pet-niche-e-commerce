import { isLocale, type Locale } from '@niche/core';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { translate } from '@/i18n';
import { loaded } from '../../../../application/load';
import type { RawParams } from '../../../../domain/catalog-query';
import { imageUrl } from '../../../../domain/media';
import { parseReviewFilters } from '../../../../domain/review-query';
import { createCatalogGateway } from '../../../../infrastructure/catalog-gateway';
import { config } from '../../../../infrastructure/config';
import { settings } from '../../../../infrastructure/settings';
import { Breadcrumb } from '../../../../presentation/catalog/Breadcrumb';
import { ProductPurchase } from '../../../../presentation/product/ProductPurchase';
import { ReviewsSection } from '../../../../presentation/product/ReviewsSection';
import { alternates, breadcrumbJsonLd, jsonLdScript, productJsonLd } from '../../../../presentation/seo';
import { ProductSection, SectionSkeleton } from '../../../../presentation/sections';
import { ServerError } from '../../../../presentation/states/ServerError';

type Props = { params: Promise<{ locale: string; slug: string }>; searchParams: Promise<RawParams> };

export async function generateMetadata({ params }: Pick<Props, 'params'>) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const product = await createCatalogGateway(locale).product(slug).catch(() => null);
  if (!product) return {};
  const image = imageUrl(product.images[0], 'large');
  return {
    title: product.seo.title[locale] || product.name[locale],
    description: product.seo.description[locale] || product.description[locale].slice(0, 160),
    alternates: alternates(config.siteUrl, locale, `/products/${encodeURIComponent(slug)}`),
    openGraph: { title: product.name[locale], type: 'website', ...(image ? { images: [image] } : {}) },
  };
}

async function Related({ locale, slug }: { locale: Locale; slug: string }) {
  const related = await loaded(createCatalogGateway(locale).related(slug));
  if (related.status !== 'ok' || related.data.length === 0) return null;
  return <ProductSection id="related" title={translate(locale, 'product.related')} section={{ status: 'ok', data: related.data }} locale={locale} />;
}

async function Reviews({ locale, slug, path, productId, raw }: { locale: Locale; slug: string; path: string; productId: string; raw: Promise<RawParams> }) {
  const filters = parseReviewFilters(await raw);
  const reviews = await loaded(createCatalogGateway(locale).reviews(slug, { page: filters.page, limit: settings.reviewsPageSize, sort: filters.sort, ...(filters.rating ? { rating: filters.rating } : {}) }));
  return reviews.status === 'ok' ? <ReviewsSection locale={locale} path={path} productId={productId} filters={filters} data={reviews.data} /> : <ServerError locale={locale} maintenance={reviews.maintenance} retryHref={path} />;
}

/**
 * There is no loading.tsx above this route and the product is awaited before anything is sent, so an unknown product
 * is a real 404. Only the parts below (related products, reviews) stream in behind skeletons.
 */
export default async function ProductPage({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const catalog = createCatalogGateway(locale);
  const product = await catalog.product(slug);
  if (!product) notFound();

  const path = `/${locale}/products/${encodeURIComponent(product.slug)}`;
  const category = await catalog.category(product.categoryId).catch(() => null);

  const crumbs = [
    { name: translate(locale, 'nav.home'), href: `/${locale}` },
    ...(category ? [{ name: category.name[locale], href: `/${locale}/categories/${encodeURIComponent(category.slug)}` }] : [{ name: translate(locale, 'nav.shop'), href: `/${locale}/products` }]),
    { name: product.name[locale] },
  ];
  const abs = (href: string | undefined) => `${config.siteUrl}${href ?? path}`;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(productJsonLd(product, locale, config.siteUrl, imageUrl(product.images[0], 'large'), config.currency)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(breadcrumbJsonLd(crumbs.map((c) => ({ name: c.name, url: abs(c.href) })))) }} />
      <Breadcrumb locale={locale} items={crumbs} />
      <ProductPurchase product={product} locale={locale} />
      <Suspense fallback={<SectionSkeleton title={translate(locale, 'product.related')} locale={locale} />}>
        <Related locale={locale} slug={slug} />
      </Suspense>
      <Suspense fallback={<SectionSkeleton title={translate(locale, 'product.reviews')} locale={locale} count={2} />}>
        <Reviews locale={locale} slug={slug} path={path} productId={product.id} raw={searchParams} />
      </Suspense>
    </>
  );
}
