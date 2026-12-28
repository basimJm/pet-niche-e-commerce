import { isLocale } from '@niche/core';
import { notFound } from 'next/navigation';
import { createCatalogGateway } from '../../../../infrastructure/catalog-gateway';
import { config } from '../../../../infrastructure/config';
import { imageUrl } from '../../../../domain/media';
import { ProductDetail } from '../../../../presentation/ProductDetail';
import { alternates, jsonLdScript, productJsonLd } from '../../../../presentation/seo';

type Props = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const product = await createCatalogGateway(locale).product(slug);
  if (!product) return {};
  return {
    title: product.seo.title[locale] || product.name[locale],
    description: product.seo.description[locale],
    alternates: alternates(config.siteUrl, locale, `/products/${encodeURIComponent(slug)}`),
  };
}

export default async function ProductPage({ params }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const product = await createCatalogGateway(locale).product(slug);
  if (!product) notFound();
  const data = productJsonLd(product, locale, config.siteUrl, imageUrl(product.images[0], 'large'), config.currency);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(data) }} />
      <ProductDetail product={product} locale={locale} />
    </>
  );
}
