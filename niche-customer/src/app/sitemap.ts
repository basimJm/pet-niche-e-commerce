import type { MetadataRoute } from 'next';
import { LOCALES } from '@niche/core';
import { config } from '../infrastructure/config';

export default function sitemap(): MetadataRoute.Sitemap {
  return LOCALES.flatMap((locale) => ['', '/products'].map((path) => ({ url: `${config.siteUrl}/${locale}${path}`, changeFrequency: 'daily' as const })));
}
