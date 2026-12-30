import path from 'node:path';
import type { NextConfig } from 'next';
import { securityHeaders } from './security-headers';

const monorepoRoot = path.resolve(import.meta.dirname, '..');

// One id per build, shared by server and client bundles, so a running tab can tell when a newer deployment replaced it.
// Set before Next forks its workers so they all inherit the same value.
process.env.BUILD_ID ??= new Date().toISOString().replace(/\D/g, '').slice(0, 14);
const buildId = process.env.BUILD_ID;

const config: NextConfig = {
  // Dev only: lets phones on the same Wi-Fi load dev resources (private LAN ranges).
  allowedDevOrigins: ['192.168.*.*', '10.*.*.*', '172.16.*.*', '*.local'],
  generateBuildId: async () => buildId,
  env: { NEXT_PUBLIC_BUILD_ID: buildId },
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
      { source: '/((?!_next/static).*)', headers: [{ key: 'Cache-Control', value: 'no-cache' }, ...securityHeaders({ apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL, development: process.env.NODE_ENV !== 'production' })] },
    ];
  },
  async redirects() {
    return [{ source: '/', destination: `/${process.env.NEXT_PUBLIC_DEFAULT_LOCALE ?? 'ar'}`, permanent: false }];
  },
};

export default config;
