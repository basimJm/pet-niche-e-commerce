import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isLocale } from '@niche/core';
import { translate } from '@/i18n';
import { safeNext } from '../../../domain/safe-path';
import { LoginFlow } from '../../../presentation/auth/LoginFlow';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ next?: string }> };

export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  const { locale } = await params;
  return { title: isLocale(locale) ? translate(locale, 'auth.loginTitle') : undefined, robots: { index: false, follow: false } };
}

export default async function LoginPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { next } = await searchParams;
  return <LoginFlow locale={locale} next={safeNext(next, `/${locale}/account`)} />;
}
