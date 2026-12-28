import type { Locale } from './locale';

export interface MoneyOptions {
  currency: string;
  fractionDigits: number;
}

const bcp = (locale: Locale) => (locale === 'ar' ? 'ar-JO-u-nu-latn' : 'en-JO');

/** Money is integer fils (1 JOD = 1000 fils). */
export function formatMoney(fils: number, locale: Locale, options: MoneyOptions): string {
  return new Intl.NumberFormat(bcp(locale), {
    style: 'currency',
    currency: options.currency,
    minimumFractionDigits: options.fractionDigits,
    maximumFractionDigits: options.fractionDigits,
  }).format(fils / 1000);
}

export function formatDate(iso: string, locale: Locale, timeZone: string, withTime = false): string {
  return new Intl.DateTimeFormat(bcp(locale), {
    timeZone,
    dateStyle: 'medium',
    ...(withTime ? { timeStyle: 'short' } : {}),
  }).format(new Date(iso));
}

export const formatNumber = (value: number, locale: Locale): string => new Intl.NumberFormat(bcp(locale)).format(value);
