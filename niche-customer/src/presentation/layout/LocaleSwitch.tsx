'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { Locale } from '@niche/core';
import { switchLocalePath } from '../../domain/safe-path';

const LABELS: Record<Locale, string> = { ar: 'العربية', en: 'English' };

/** Links to the same page in the other language, keeping the query string. */
export function LocaleSwitch({ locale }: { locale: Locale }) {
  const pathname = usePathname();
  const [search, setSearch] = useState('');
  useEffect(() => setSearch(window.location.search), [pathname]);
  const other: Locale = locale === 'ar' ? 'en' : 'ar';
  return (
    <a className="lang" data-reload href={`${switchLocalePath(pathname, other)}${search}`} hrefLang={other} lang={other}>
      {LABELS[other]}
    </a>
  );
}
