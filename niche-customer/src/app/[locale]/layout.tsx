import type { Metadata, Viewport } from 'next';
import { Cairo, Nunito } from 'next/font/google';
import { notFound } from 'next/navigation';
import { directionOf, isLocale, localized, LOCALES } from '@niche/core';
import { translate } from '@/i18n';
import { Container, SkipLink, preferencesScript } from '@niche/ui';
import { brand } from '../../infrastructure/brand';
import { config } from '../../infrastructure/config';
import { Header } from '../../presentation/Header';
import { alternates } from '../../presentation/seo';
import '../globals.css';

// next/font needs literal options; the names mirror brand.fonts in the brand config.
const arabic = Cairo({ subsets: ['arabic'], variable: '--font-ar', display: 'swap' });
const latin = Nunito({ subsets: ['latin'], variable: '--font-en', display: 'swap' });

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

  return (
    <html lang={locale} dir={directionOf(locale)} className={`${arabic.variable} ${latin.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: preferencesScript }} />
      </head>
      <body>
        <SkipLink href="#main">{translate(locale, 'common.skipToContent')}</SkipLink>
        <Header locale={locale} brand={brand} />
        <Container as="main">
          <div id="main" tabIndex={-1}>
            {children}
          </div>
        </Container>
        <footer className="footer">
          <Container>{localized(brand.name, locale)}</Container>
        </footer>
      </body>
    </html>
  );
}
