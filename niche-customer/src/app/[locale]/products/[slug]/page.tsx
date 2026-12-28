import { isLocale } from '@niche/core';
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
import { ProductSection } from '../../../../presentation/sections';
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

// No loading.tsx above this route: an unknown product must answer with a real 404 status, which streaming would prevent.
export default async function ProductPage({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const catalog = createCatalogGateway(locale);
  const product = await catalog.product(slug);
  if (!product) notFound();

  const reviewFilters = parseReviewFilters(await searchParams);
  const path = `/${locale}/products/${encodeURIComponent(product.slug)}`;
  const [category, related, reviews] = await Promise.all([
    catalog.category(product.categoryId).catch(() => null),
    loaded(catalog.related(slug)),
    loaded(catalog.reviews(slug, { page: reviewFilters.page, limit: settings.reviewsPageSize, sort: reviewFilters.sort, ...(reviewFilters.rating ? { rating: reviewFilters.rating } : {}) })),
  ]);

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
      {related.status === 'ok' && related.data.length > 0 ? <ProductSection id="related" title={translate(locale, 'product.related')} section={{ status: 'ok', data: related.data }} locale={locale} /> : null}
      {reviews.status === 'ok' ? <ReviewsSection locale={locale} path={path} productId={product.id} filters={reviewFilters} data={reviews.data} /> : <ServerError locale={locale} maintenance={reviews.maintenance} retryHref={path} />}
    </>
  );
}
