'use client';

import { usePathname } from 'next/navigation';
import { DEFAULT_LOCALE, isLocale } from '@niche/core';
import { StateMessage } from '@niche/ui';
import { translate } from '@/i18n';
import { ButtonLink } from '@/presentation/links';

export default function NotFound() {
  const segment = usePathname().split('/')[1] ?? '';
  const locale = isLocale(segment) ? segment : DEFAULT_LOCALE;
  return <StateMessage kind="empty" title={translate(locale, 'states.notFoundTitle')} action={<ButtonLink href={`/${locale}`}>{translate(locale, 'states.home')}</ButtonLink>} />;
}
