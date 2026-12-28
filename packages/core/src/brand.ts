import type { Locale } from './locale';

export interface Localized {
  ar: string;
  en: string;
}

/** The single white-label configuration. Change this object (or provide another) to rebrand both apps. */
export interface BrandConfig {
  name: Localized;
  tagline: Localized;
  logo: { src: string; alt: Localized };
  colors: { primary: string; accent: string };
  fonts: { arabic: string; latin: string };
  contacts: { phone: string; whatsapp: string; email: string };
  seo: { title: Localized; description: Localized; ogImage: string };
}

export const defaultBrand: BrandConfig = {
  name: { ar: 'متجر الحيوانات', en: 'Pet Store' },
  tagline: { ar: 'كل ما يحتاجه رفيقك', en: 'Everything your companion needs' },
  logo: { src: '/brand/logo.svg', alt: { ar: 'شعار المتجر', en: 'Store logo' } },
  colors: { primary: '#c2562b', accent: '#2f6f5e' },
  fonts: { arabic: 'Cairo', latin: 'Nunito' },
  contacts: { phone: '', whatsapp: '', email: '' },
  seo: {
    title: { ar: 'متجر الحيوانات الأليفة', en: 'Pet products store' },
    description: { ar: 'منتجات وإكسسوارات للحيوانات الأليفة', en: 'Products and accessories for pets' },
    ogImage: '/brand/og.png',
  },
};

export const localized = (value: Localized, locale: Locale): string => value[locale];
