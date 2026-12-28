import { revalidateTag } from 'next/cache';
import { authorizeRevalidation } from '../../../application/revalidate';
import { CATALOG_TAG } from '../../../infrastructure/http';

export const dynamic = 'force-dynamic';

const STATUS = { unconfigured: 503, forbidden: 403 } as const;

/** Called by the backend or an operator after an admin changes banners or categories (docs/caching.md). */
export async function POST(request: Request) {
  const decision = authorizeRevalidation(process.env.REVALIDATE_SECRET, request.headers.get('x-revalidate-secret'));
  if (decision !== 'allowed') return Response.json({ revalidated: false }, { status: STATUS[decision], headers: { 'Cache-Control': 'no-store' } });
  revalidateTag(CATALOG_TAG, { expire: 0 });
  return Response.json({ revalidated: true, tag: CATALOG_TAG }, { headers: { 'Cache-Control': 'no-store' } });
}
