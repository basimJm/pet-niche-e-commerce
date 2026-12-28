import { notFound } from 'next/navigation';
import { isLocale } from '@niche/core';
import { LoginForm } from '../../../presentation/LoginForm';

export default async function LoginPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <main id="main" className="login-page">
      <LoginForm locale={locale} />
    </main>
  );
}
