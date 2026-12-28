// Response headers that harden every page. Origins come from env so nothing is hardcoded per environment.
export interface SecurityEnv {
  apiBaseUrl?: string;
  development: boolean;
}

function origin(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

export function contentSecurityPolicy({ apiBaseUrl, development }: SecurityEnv): string {
  const api = origin(apiBaseUrl);
  const connect = ["'self'", ...(api ? [api] : [])];
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    // Next streams inline bootstrap scripts; a per-request nonce would make every page dynamic, so inline is allowed for scripts only.
    'script-src': ["'self'", "'unsafe-inline'", ...(development ? ["'unsafe-eval'"] : [])],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:', 'https:', ...(development && api ? [api] : [])],
    'font-src': ["'self'", 'data:'],
    'connect-src': connect,
    'frame-ancestors': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'object-src': ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ');
}

export function securityHeaders(env: SecurityEnv): { key: string; value: string }[] {
  return [
    { key: 'Content-Security-Policy', value: contentSecurityPolicy(env) },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ...(env.development ? [] : [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }]),
  ];
}
