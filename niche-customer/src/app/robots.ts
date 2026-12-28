import type { MetadataRoute } from 'next';
import { config } from '../infrastructure/config';

export default function robots(): MetadataRoute.Robots {
  // Mock and dev deployments must never be indexed.
  const allow = config.appEnv === 'prod';
  return { rules: allow ? { userAgent: '*', allow: '/' } : { userAgent: '*', disallow: '/' }, sitemap: `${config.siteUrl}/sitemap.xml` };
}
