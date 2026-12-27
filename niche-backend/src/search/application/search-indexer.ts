import { Injectable, Logger } from '@nestjs/common';
import { PRODUCT_CHANGED_EVENT } from '../../products/application/product-change-notifier.js';
import { ProductService } from '../../products/application/product.service.js';
import type { Product } from '../../products/domain/product.js';
import { Outbox } from '../../shared/application/outbox.js';
import { AppConfig } from '../../shared/config/app-config.module.js';
import {
  documentFingerprint,
  isIndexable,
  toSearchDocument,
  type SearchDocument,
} from '../domain/search-document.js';
import { DiscountScheduler } from './discount-scheduler.js';
import { SearchEngine } from './search-engine.js';

/** Re-reads after each write; a changed product means another update raced us, so write again. */
const MAX_SYNC_PASSES = 4;

/** Keeps the search index equal to the catalog. MongoDB is the source of truth. */
@Injectable()
export class SearchIndexer {
  private readonly logger = new Logger(SearchIndexer.name);

  constructor(
    private readonly config: AppConfig,
    private readonly engine: SearchEngine,
    private readonly products: ProductService,
    private readonly outbox: Outbox,
    private readonly discounts: DiscountScheduler,
  ) {}

  /**
   * Writes the latest database state of one product to the index. Jobs may run twice or out of
   * order: each one reads fresh data, and after writing it checks that the data did not change
   * meanwhile, so an older job can never leave older data behind.
   */
  async sync(productId: string, now = new Date()): Promise<'indexed' | 'removed'> {
    let outcome: 'indexed' | 'removed' = 'removed';
    for (let pass = 1; pass <= MAX_SYNC_PASSES; pass++) {
      const product = await this.products.findById(productId);
      const wanted = this.documentFor(product, now);
      if (wanted) await this.engine.upsert(wanted);
      else await this.engine.remove(productId);
      outcome = wanted ? 'indexed' : 'removed';

      const after = await this.products.findById(productId);
      const check = this.documentFor(after, now);
      const unchanged = wanted && check ? documentFingerprint(wanted) === documentFingerprint(check) : !wanted && !check;
      if (unchanged) {
        if (after) await this.discounts.schedule(after, now);
        else await this.discounts.clear(productId);
        return outcome;
      }
    }
    // Still changing after several passes: the outbox event of that change triggers another sync.
    this.logger.warn({ productId }, 'product kept changing during index sync');
    return outcome;
  }

  private documentFor(product: Product | null, now: Date): SearchDocument | undefined {
    return product && isIndexable(product) ? toSearchDocument(product, now) : undefined;
  }

  /**
   * Rebuilds the index from the database into a new collection and swaps it in. Changes made
   * while it builds are replayed twice: into the new collection before the swap and through the
   * live alias after it, so none is lost.
   */
  async reindexAll(now = new Date()): Promise<number> {
    const startedAt = new Date(now.getTime() - this.config.get('SEARCH_REINDEX_REPLAY_MARGIN_SECONDS') * 1000);
    const size = this.config.get('SEARCH_REINDEX_BATCH_SIZE');
    const rebuild = await this.engine.beginRebuild();
    let total = 0;
    try {
      for (let after: string | undefined; ; ) {
        const batch = await this.products.publishedBatch(after, size);
        if (!batch.length) break;
        after = batch.at(-1)!.id;
        await rebuild.add(batch.map((p) => toSearchDocument(p, now)));
        total += batch.length;
      }
      for (const id of await this.outbox.aggregatesChangedSince(PRODUCT_CHANGED_EVENT, startedAt)) {
        const doc = this.documentFor(await this.products.findById(id), now);
        if (doc) await rebuild.add([doc]);
        else await rebuild.remove([id]);
      }
      await rebuild.commit();
    } catch (error) {
      await rebuild.abort();
      throw error;
    }
    for (const id of await this.outbox.aggregatesChangedSince(PRODUCT_CHANGED_EVENT, startedAt)) await this.sync(id);
    return total;
  }
}
