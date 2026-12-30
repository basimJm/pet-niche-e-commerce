import path from 'node:path';
import type { NextConfig } from 'next';

const monorepoRoot = path.resolve(import.meta.dirname, '..');

// One id per build, shared by server and client bundles, so a running tab can tell when a newer deployment replaced it.
process.env.BUILD_ID ??= new Date().toISOString().replace(/\D/g, '').slice(0, 14);
const buildId = process.env.BUILD_ID;

// Sent on every response. script-src is left to Next.js (inline bootstrap scripts need a nonce setup that is a later hardening step).
const SECURITY_HEADERS = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
];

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
      { source: '/_next/static/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }, ...SECURITY_HEADERS] },
      // Admin data is private: nothing is stored by browsers or shared caches, and crawlers are told to stay away.
      { source: '/((?!_next/static).*)', headers: [{ key: 'Cache-Control', value: 'no-store' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' }, ...SECURITY_HEADERS] },
    ];
  },
  async redirects() {
    return [{ source: '/', destination: `/${process.env.NEXT_PUBLIC_DEFAULT_LOCALE ?? 'en'}`, permanent: false }];
  },
};

export default config;
