import { notFound } from 'next/navigation';
import { PageHeading } from '@/presentation/PageHeading';
import { isLocale } from '@niche/core';
import { loaded } from '../../../../application/load';
import { createContentGateway } from '../../../../infrastructure/content-gateway';
import { config } from '../../../../infrastructure/config';
import { Markdown } from '../../../../presentation/Markdown';
import { alternates } from '../../../../presentation/seo';
import { ServerError } from '../../../../presentation/states/ServerError';

type Props = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const page = await createContentGateway(locale).page(slug).catch(() => null);
  return page ? { title: page.title[locale], alternates: alternates(config.siteUrl, locale, `/pages/${encodeURIComponent(slug)}`) } : {};
}

export default async function StaticPageRoute({ params }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const result = await loaded(createContentGateway(locale).page(slug));
  if (result.status === 'error') return <ServerError locale={locale} maintenance={result.maintenance} retryHref={`/${locale}/pages/${encodeURIComponent(slug)}`} />;
  if (!result.data) notFound();
  const page = result.data;
  return (
    <article className="section page">
      <PageHeading title={page.title[locale]} />
      <Markdown source={page.content[locale]} />
    </article>
  );
}
