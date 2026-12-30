import { formatDate, formatMoney, type Locale } from '@niche/core';
import { translate } from '@/i18n';
import type { ProductCardProps } from '@niche/ui';
import { hoverImageUrl, imageUrl } from '../domain/media';
import type { ProductCard } from '../domain/types';
import { config } from '../infrastructure/config';
import { AppLink } from './links';

export const money = (fils: number, locale: Locale) =>
  formatMoney(fils, locale, { currency: config.currency, fractionDigits: config.currencyFractionDigits });

export const date = (iso: string, locale: Locale, withTime = false) => formatDate(iso, locale, config.timeZone, withTime);

export const productPath = (locale: Locale, slug: string) => `/${locale}/products/${encodeURIComponent(slug)}`;

/** Presentation data for one product card; price and stock come from the API untouched. */
export function toCardProps(card: ProductCard, locale: Locale): ProductCardProps {
  return {
    href: productPath(locale, card.slug),
    name: card.name[locale],
    imageUrl: imageUrl(card.image, 'thumb'),
    secondImageUrl: hoverImageUrl(card.image),
    imageAlt: card.name[locale],
    price: money(card.salePrice, locale),
    originalPrice: card.onSale ? money(card.price, locale) : null,
    badge: card.onSale ? `-${Math.round((1 - card.salePrice / card.price) * 100)}%` : null,
    outOfStockLabel: card.inStock ? null : translate(locale, 'product.outOfStock'),
    LinkComponent: AppLink,
  };
}
