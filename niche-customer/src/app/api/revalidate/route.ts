import { revalidateTag } from 'next/cache';
import { revalidationResponse } from '../../../application/revalidate';
import { CATALOG_TAG } from '../../../infrastructure/http';

export const dynamic = 'force-dynamic';

/** Called by the backend outbox (REVALIDATE_URL) after banner, category, product or page changes (docs/caching.md). */
export async function POST(request: Request) {
  const { status, body } = revalidationResponse(process.env.REVALIDATE_SECRET, request.headers.get('x-revalidate-secret'), CATALOG_TAG, (tag) => revalidateTag(tag, { expire: 0 }));
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}
