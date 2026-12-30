import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Sans_Arabic, Inter } from 'next/font/google';
import { notFound } from 'next/navigation';
import { directionOf, isLocale, localized, LOCALES } from '@niche/core';
import { createPreferencesScript } from '@niche/ui';
import { brand } from '../../infrastructure/brand';
import { config } from '../../infrastructure/config';
import { AppProviders } from '../../presentation/context';
import '../globals.css';

// next/font needs literal options; the names mirror brand.fonts in the brand config.
const arabic = IBM_Plex_Sans_Arabic({ subsets: ['arabic'], weight: ['400', '500', '600', '700'], variable: '--font-ar', display: 'swap' });
const latin = Inter({ subsets: ['latin'], variable: '--font-en', display: 'swap' });
const preferencesScript = createPreferencesScript('console');

export const dynamicParams = false;
export const generateStaticParams = () => LOCALES.map((locale) => ({ locale }));

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return {
    metadataBase: new URL(config.siteUrl),
    title: { default: localized(brand.name, locale), template: `%s | ${localized(brand.name, locale)}` },
    robots: { index: false, follow: false },
  };
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <html lang={locale} dir={directionOf(locale)} className={`${arabic.variable} ${latin.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: preferencesScript }} />
      </head>
      <body>
        <AppProviders locale={locale}>{children}</AppProviders>
      </body>
    </html>
  );
}
