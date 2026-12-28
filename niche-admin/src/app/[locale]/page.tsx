import { notFound } from 'next/navigation';
import { isLocale } from '@niche/core';
import { translate } from '@/i18n';
import { StateMessage } from '@niche/ui';
import { brand } from '../../infrastructure/brand';
import { AdminShell } from '../../presentation/AdminShell';

export default async function DashboardPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <AdminShell locale={locale} brand={brand} current="dashboard">
      <h1>{translate(locale, 'admin.dashboard.title')}</h1>
      <StateMessage kind="empty" title={translate(locale, 'admin.dashboard.empty')} />
    </AdminShell>
  );
}
