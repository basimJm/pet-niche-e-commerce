import type { Metadata, Viewport } from 'next';
import { Cairo, Fraunces, Nunito } from 'next/font/google';
import { notFound } from 'next/navigation';
import { directionOf, isLocale, localized, LOCALES } from '@niche/core';
import { translate } from '@/i18n';
import { Container, SkipLink, preferencesScript } from '@niche/ui';
import { brand } from '../../infrastructure/brand';
import { config } from '../../infrastructure/config';
import { createContentGateway } from '../../infrastructure/content-gateway';
import { Footer } from '../../presentation/layout/Footer';
import { Header } from '../../presentation/layout/Header';
import { LinkInterceptor } from '../../presentation/layout/LinkInterceptor';
import { MobileNav } from '../../presentation/layout/MobileNav';
import { StatusBanners } from '../../presentation/layout/StatusBanners';
import { AppProviders } from '../../presentation/providers/AppProviders';
import { alternates, jsonLdScript, organizationJsonLd } from '../../presentation/seo';
import '../globals.css';

// next/font needs literal options; the names mirror brand.fonts in the brand config.
const arabic = Cairo({ subsets: ['arabic'], variable: '--font-ar', display: 'swap' });
const latin = Nunito({ subsets: ['latin'], variable: '--font-en', display: 'swap' });
const display = Fraunces({ subsets: ['latin'], variable: '--font-display-a', display: 'swap' });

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
    <html lang={locale} dir={directionOf(locale)} className={`${arabic.variable} ${latin.variable} ${display.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: preferencesScript }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(organizationJsonLd(brand, locale, config.siteUrl)) }} />
      </head>
      <body>
        <SkipLink href="#main">{translate(locale, 'common.skipToContent')}</SkipLink>
        <AppProviders locale={locale}>
          <LinkInterceptor />
          <StatusBanners locale={locale} />
          <Header locale={locale} brand={brand} />
          <Container as="main">
            <div id="main" tabIndex={-1}>
              {children}
            </div>
          </Container>
          <Footer locale={locale} brand={brand} pages={pages} />
          <MobileNav locale={locale} />
        </AppProviders>
      </body>
    </html>
  );
}
