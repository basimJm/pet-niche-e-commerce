import { unwrap } from '@niche/api-client';

interface Envelope<D, M> {
  success: true;
  data: D;
  meta: M;
  message: string;
}

/** Like `unwrap`, but keeps the endpoint specific `meta` (review summary, unread count, popular searches). */
export async function withMeta<D, M>(call: Promise<{ data?: Envelope<D, M>; error?: unknown; response: Response }>): Promise<{ data: D; meta: M }> {
  return unwrap<{ data: D; meta: M }>(
    call.then((result) => ({ ...result, data: result.data ? { success: true as const, data: { data: result.data.data, meta: result.data.meta } } : undefined })),
  );
}
