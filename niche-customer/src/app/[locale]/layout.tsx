import type { Metadata, Viewport } from 'next';
import { Fraunces, IBM_Plex_Sans_Arabic, Inter, Noto_Naskh_Arabic } from 'next/font/google';
import { notFound } from 'next/navigation';
import { directionOf, isLocale, localized, LOCALES } from '@niche/core';
import { translate } from '@/i18n';
import { SkipLink, preferencesScript } from '@niche/ui';
import { CartDrawer } from '../../presentation/cart/CartDrawer';
import { brand } from '../../infrastructure/brand';
import { config } from '../../infrastructure/config';
import { createContentGateway } from '../../infrastructure/content-gateway';
import { Footer } from '../../presentation/layout/Footer';
import { Header } from '../../presentation/layout/Header';
import { MobileNav } from '../../presentation/layout/MobileNav';
import { StatusBanners } from '../../presentation/layout/StatusBanners';
import { AppProviders } from '../../presentation/providers/AppProviders';
import { alternates, jsonLdScript, organizationJsonLd } from '../../presentation/seo';
import '../globals.css';

// Noto Serif Arabic is not in this Next version's font list, so the serif Arabic display face is Noto Naskh Arabic (see STATUS decisions).
// next/font needs literal options; the families follow docs/design-system.md (D-15) and are mapped to tokens in globals.css.
const displayLatin = Fraunces({ subsets: ['latin'], variable: '--font-display-latin', display: 'swap' });
const displayArabic = Noto_Naskh_Arabic({ subsets: ['arabic'], variable: '--font-display-arabic', display: 'swap', weight: ['500', '600', '700'] });
const bodyLatin = Inter({ subsets: ['latin'], variable: '--font-body-latin', display: 'swap' });
const bodyArabic = IBM_Plex_Sans_Arabic({ subsets: ['arabic'], variable: '--font-body-arabic', display: 'swap', weight: ['400', '500', '600', '700'] });
const fontClasses = [displayLatin, displayArabic, bodyLatin, bodyArabic].map((font) => font.variable).join(' ');

export const dynamicParams = false;
export const generateStaticParams = () => LOCALES.map((locale) => ({ locale }));

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return {
    metadataBase: new URL(config.siteUrl),
    title: { default: localized(brand.seo.title, locale), template: `%s | ${localized(brand.name, locale)}` },
    description: localized(brand.seo.description, locale),
    alternates: alternates(config.siteUrl, locale, ''),
    openGraph: { siteName: localized(brand.name, locale), locale, images: [brand.seo.ogImage] },
  };
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  const pages = await createContentGateway(locale).pages().catch(() => []);

  return (
    <html lang={locale} dir={directionOf(locale)} className={fontClasses} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: preferencesScript }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(organizationJsonLd(brand, locale, config.siteUrl)) }} />
      </head>
      <body>
        <SkipLink href="#main">{translate(locale, 'common.skipToContent')}</SkipLink>
        <AppProviders locale={locale}>
          <StatusBanners locale={locale} />
          <Header locale={locale} brand={brand} />
          <main id="main" tabIndex={-1}>
            {children}
          </main>
          <Footer locale={locale} brand={brand} pages={pages} />
          <MobileNav locale={locale} />
          <CartDrawer />
        </AppProviders>
      </body>
    </html>
  );
}
