import { notFound } from 'next/navigation';
import { isLocale } from '@niche/core';
import { LoginForm } from '../../../presentation/LoginForm';
import { sectionTitle } from '../section';

export const generateMetadata = sectionTitle('admin.login.title');

export default async function LoginPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <main id="main" className="login-page">
      <LoginForm />
    </main>
  );
}
