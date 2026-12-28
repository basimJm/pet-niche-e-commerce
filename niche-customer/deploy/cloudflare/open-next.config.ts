import { defineCloudflareConfig } from '@opennextjs/cloudflare';
import r2IncrementalCache from '@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache';
import doQueue from '@opennextjs/cloudflare/overrides/queue/do-queue';
import d1NextTagCache from '@opennextjs/cloudflare/overrides/tag-cache/d1-next-tag-cache';

// Only the tagged catalog fetches (banners, categories, pages, sitemap; 60 s, tag `catalog`) and prerendered routes use these caches.
// Price, stock and private pages are no-store and never reach them (docs/caching.md).
// No regional cache on purpose: it could serve a revalidated entry for up to a minute after POST /api/revalidate.
export default defineCloudflareConfig({
  incrementalCache: r2IncrementalCache,
  queue: doQueue,
  // revalidateTag (POST /api/revalidate) writes here; Next 16 mode.
  tagCache: d1NextTagCache,
});
