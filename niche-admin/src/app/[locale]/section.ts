import type { Metadata } from 'next';
import { isLocale } from '@niche/core';
import { translate, type MessageKey } from '@/i18n';

/** Page title for a section, in the request language (route glue, covered by the e2e suite). */
export const sectionTitle =
  (key: MessageKey) =>
  async ({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> => {
    const { locale } = await params;
    return isLocale(locale) ? { title: translate(locale, key) } : {};
  };
