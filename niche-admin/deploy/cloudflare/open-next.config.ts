import { defineCloudflareConfig } from '@opennextjs/cloudflare';

// No incremental cache: price/stock pages are dynamic and private pages must never be cached (see docs/caching.md).
export default defineCloudflareConfig();
