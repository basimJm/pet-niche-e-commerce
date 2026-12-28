import { localized, type BrandConfig, type Locale } from '@niche/core';
import type { Product } from '../domain/types';

export const LOCALES_FOR_SEO = ['ar', 'en'] as const;

/** hreflang alternates for a path such as `/products/x` (without locale). */
export function alternates(siteUrl: string, locale: Locale, path: string) {
  const url = (l: string) => `${siteUrl}/${l}${path}`;
  return {
    canonical: url(locale),
    languages: { ar: url('ar'), en: url('en'), 'x-default': url('ar') },
  };
}

/** schema.org Product data; price is converted from fils to JOD. */
export function productJsonLd(product: Product, locale: Locale, siteUrl: string, image: string | null, currency: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name[locale],
    description: product.description[locale],
    ...(image ? { image } : {}),
    sku: product.id,
    url: `${siteUrl}/${locale}/products/${product.slug}`,
    ...(product.rating.count > 0
      ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: product.rating.average, reviewCount: product.rating.count } }
      : {}),
    offers: {
      '@type': 'Offer',
      priceCurrency: currency,
      price: (product.salePrice / 1000).toFixed(3),
      availability: product.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    },
  };
}

/** JSON for a script tag: `<` is escaped so data can never close the tag. */
export const jsonLdScript = (data: unknown): string => JSON.stringify(data).replace(/</g, '\\u003c');

export function organizationJsonLd(brand: BrandConfig, locale: Locale, siteUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: localized(brand.name, locale),
    url: `${siteUrl}/${locale}`,
    logo: `${siteUrl}${brand.logo.src}`,
  };
}

export function breadcrumbJsonLd(items: { name: string; url: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({ '@type': 'ListItem', position: index + 1, name: item.name, item: item.url })),
  };
}
