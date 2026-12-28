import { BUILD_ID } from '../../../infrastructure/build-id';

// Never cached: the point is to learn about a deployment that happened after the page was served.
export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json({ buildId: BUILD_ID }, { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
}
