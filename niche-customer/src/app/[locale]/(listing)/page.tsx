import { isLocale } from '@niche/core';
import { translate } from '@/i18n';
import { notFound } from 'next/navigation';
import { loadHomePage } from '../../../application/home';
import { brand } from '../../../infrastructure/brand';
import { createCatalogGateway } from '../../../infrastructure/catalog-gateway';
import { Hero, ValueStrip } from '../../../presentation/Hero';
import { CategoryTiles, ProductSection } from '../../../presentation/sections';

// Product cards carry price and stock, which must always be fresh.
export const dynamic = 'force-dynamic';

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const home = await loadHomePage(createCatalogGateway(locale));
  const banner = home.banners.status === 'ok' ? (home.banners.data[0] ?? null) : null;

  return (
    <>
      <Hero banner={banner} brand={brand} locale={locale} />
      <ValueStrip locale={locale} />
      {home.categories.status === 'ok' ? <CategoryTiles categories={home.categories.data} locale={locale} /> : null}
      <ProductSection id="best-sellers" title={translate(locale, 'home.bestSellers')} section={home.bestSellers} locale={locale} />
      <ProductSection id="new-arrivals" title={translate(locale, 'home.newArrivals')} section={home.newArrivals} locale={locale} />
      <ProductSection id="recommended" title={translate(locale, 'home.recommended')} section={home.recommended} locale={locale} />
    </>
  );
}
