/** Compares in constant time so the secret cannot be guessed from response timing. */
function same(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export type RevalidationDecision = 'allowed' | 'forbidden' | 'unconfigured';

/** Who may drop the catalog cache: only a caller that knows the server-side secret. No secret configured means closed. */
export function authorizeRevalidation(configured: string | undefined, presented: string | null): RevalidationDecision {
  if (!configured) return 'unconfigured';
  return presented !== null && same(configured, presented) ? 'allowed' : 'forbidden';
}

const STATUS = { unconfigured: 503, forbidden: 403, allowed: 200 } as const;

/** The whole route contract: 200 with the secret (and the tag dropped), 403 for a wrong or missing one, 503 when unconfigured. */
export function revalidationResponse(configured: string | undefined, presented: string | null, tag: string, expire: (tag: string) => void) {
  const decision = authorizeRevalidation(configured, presented);
  if (decision === 'allowed') expire(tag);
  return { status: STATUS[decision], body: decision === 'allowed' ? { revalidated: true, tag } : { revalidated: false } };
}
