import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { ProductService } from '../../products/application/product.service.js';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { REDIS } from '../../shared/infrastructure/redis/redis.module.js';
import { documentFingerprint, isIndexable, toSearchDocument, type SearchDocument } from '../domain/search-document.js';
import { SearchEngine } from './search-engine.js';
import { SearchIndexer } from './search-indexer.js';

const LAST_RESULT_KEY = 'search:reconcile:last';

export interface ReconcileResult {
  at: string;
  missing: number;
  outdated: number;
  extra: number;
  fixed: number;
}

/** Compares MongoDB with the index and repairs every difference through `SearchIndexer.sync`. */
@Injectable()
export class SearchReconciler {
  private readonly logger = new Logger(SearchReconciler.name);

  constructor(
    private readonly config: AppConfig,
    private readonly engine: SearchEngine,
    private readonly products: ProductService,
    private readonly indexer: SearchIndexer,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async reconcile(now = new Date()): Promise<ReconcileResult> {
    const indexed = new Map((await this.engine.exportAll()).map((d) => [d.id, d] as const));
    const wanted = new Map<string, SearchDocument>();
    const size = this.config.get('SEARCH_REINDEX_BATCH_SIZE');
    for (let after: string | undefined; ; ) {
      const batch = await this.products.publishedBatch(after, size);
      if (!batch.length) break;
      after = batch.at(-1)!.id;
      for (const product of batch) if (isIndexable(product)) wanted.set(product.id, toSearchDocument(product, now));
    }

    const missing = [...wanted.keys()].filter((id) => !indexed.has(id));
    const outdated = [...wanted].filter(([id, doc]) => indexed.has(id) && documentFingerprint(doc) !== documentFingerprint(indexed.get(id)!)).map(([id]) => id);
    const extra = [...indexed.keys()].filter((id) => !wanted.has(id));

    // Re-planning discount jobs for dated discounts keeps them alive even if a job was lost.
    const dated = await this.products.idsWithDatedDiscount();
    const toFix = new Set([...missing, ...outdated, ...extra]);
    for (const id of new Set([...toFix, ...dated])) await this.indexer.sync(id, now);

    const result: ReconcileResult = { at: now.toISOString(), missing: missing.length, outdated: outdated.length, extra: extra.length, fixed: toFix.size };
    if (toFix.size) this.logger.warn({ ...result, missingIds: missing, outdatedIds: outdated, extraIds: extra }, 'search reconcile repaired differences');
    else this.logger.log(result, 'search reconcile found no differences');
    await this.redis.set(LAST_RESULT_KEY, JSON.stringify(result)).catch(() => undefined);
    return result;
  }

  async lastResult(): Promise<ReconcileResult | null> {
    try {
      const raw = await this.redis.get(LAST_RESULT_KEY);
      return raw ? (JSON.parse(raw) as ReconcileResult) : null;
    } catch {
      return null;
    }
  }
}
