import { isLocale } from '@niche/core';
import { translate } from '@/i18n';
import { notFound } from 'next/navigation';
import { createCatalogGateway } from '../../../../infrastructure/catalog-gateway';
import { config } from '../../../../infrastructure/config';
import { alternates } from '../../../../presentation/seo';
import { ProductGrid } from '../../../../presentation/sections';
import { StateMessage } from '@niche/ui';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return isLocale(locale) ? { title: translate(locale, 'nav.shop'), alternates: alternates(config.siteUrl, locale, '/products') } : {};
}

export default async function CatalogPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ categoryId?: string; page?: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { categoryId, page } = await searchParams;
  const result = await createCatalogGateway(locale).products({ ...(categoryId ? { categoryId } : {}), page: Math.max(1, Number(page) || 1) });

  return (
    <section className="section">
      <h1 className="section__title">{translate(locale, 'nav.shop')}</h1>
      {result.items.length > 0 ? <ProductGrid products={result.items} locale={locale} /> : <StateMessage kind="empty" title={translate(locale, 'common.empty')} />}
    </section>
  );
}
