import { Injectable } from '@nestjs/common';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { CdnPurger } from '../application/ports.js';

/** Cloudflare accepts a limited number of URLs per purge call. */
const PURGE_BATCH_SIZE = 30;

@Injectable()
export class CloudflareCdnPurger extends CdnPurger {
  constructor(private readonly config: AppConfig) {
    super();
  }

  async purge(urls: string[]) {
    const zone = this.config.get('CLOUDFLARE_ZONE_ID');
    const token = this.config.get('CLOUDFLARE_API_TOKEN');
    if (!zone || !token || !urls.length) return;
    const base = this.config.get('CLOUDFLARE_API_BASE_URL').replace(/\/+$/, '');
    for (let i = 0; i < urls.length; i += PURGE_BATCH_SIZE) {
      const response = await fetch(`${base}/zones/${zone}/purge_cache`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ files: urls.slice(i, i + PURGE_BATCH_SIZE) }),
        signal: AbortSignal.timeout(this.config.get('STORAGE_TIMEOUT_MS')),
      });
      const body = (await response.json().catch(() => null)) as { success?: boolean } | null;
      if (!response.ok || !body?.success) throw new Error(`Cloudflare purge failed with status ${response.status}`);
    }
  }
}
