import type { MetadataRoute } from 'next';

// The admin panel is never indexed, in any environment.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', disallow: '/' } };
}
