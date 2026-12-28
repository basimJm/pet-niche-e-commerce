import path from 'node:path';
import type { NextConfig } from 'next';

const monorepoRoot = path.resolve(import.meta.dirname, '..');

const config: NextConfig = {
  // BUILD_TARGET=node produces a self-contained server (`.next/standalone`) that runs on any Node host.
  // The Cloudflare adapter is configured in deploy/cloudflare only and needs no code here.
  ...(process.env.BUILD_TARGET === 'node' ? { output: 'standalone' as const } : {}),
  outputFileTracingRoot: monorepoRoot,
  transpilePackages: ['@niche/ui', '@niche/core', '@niche/api-client'],
  poweredByHeader: false,
  reactStrictMode: true,
  // Hashed assets are immutable; HTML is never cached by the browser so a deploy shows up on the next navigation.
  async headers() {
    return [
      { source: '/_next/static/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      // Admin data is private: nothing is stored by browsers or shared caches, and crawlers are told to stay away.
      { source: '/((?!_next/static).*)', headers: [{ key: 'Cache-Control', value: 'no-store' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    ];
  },
  async redirects() {
    return [{ source: '/', destination: `/${process.env.NEXT_PUBLIC_DEFAULT_LOCALE ?? 'en'}`, permanent: false }];
  },
};

export default config;
