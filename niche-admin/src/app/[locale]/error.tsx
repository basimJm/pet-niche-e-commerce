'use client';

import { StateMessage, Button } from '@niche/ui';
import { isLocale, DEFAULT_LOCALE } from '@niche/core';
import { translate } from '@/i18n';
import { useParams } from 'next/navigation';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const { locale: raw } = useParams<{ locale: string }>();
  const locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  return <StateMessage kind="error" title={translate(locale, 'common.error')} action={<Button onClick={reset}>{translate(locale, 'common.retry')}</Button>} />;
}
