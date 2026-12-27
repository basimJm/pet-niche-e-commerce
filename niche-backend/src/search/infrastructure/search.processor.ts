import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { Outbox } from '../../shared/application/outbox.js';
import { SEARCH_QUEUE } from '../../shared/infrastructure/queue/queue-names.js';
import { SearchIndexer } from '../application/search-indexer.js';
import { SearchReconciler } from '../application/search-reconciler.js';
import { SearchAlerts } from './search-alerts.js';
import {
  DISCOUNT_BOUNDARY_JOB,
  RECONCILE_JOB,
  REINDEX_ALL_JOB,
  SYNC_PRODUCT_JOB,
  type DiscountBoundaryJob,
  type SyncProductJob,
} from './search-jobs.js';

@Processor(SEARCH_QUEUE)
export class SearchProcessor extends WorkerHost {
  private readonly logger = new Logger(SearchProcessor.name);

  constructor(
    private readonly indexer: SearchIndexer,
    private readonly reconciler: SearchReconciler,
    private readonly outbox: Outbox,
    private readonly alerts: SearchAlerts,
  ) {
    super();
  }

  async process(job: Job): Promise<unknown> {
    switch (job.name) {
      case SYNC_PRODUCT_JOB: {
        const { productId, eventIds } = job.data as SyncProductJob;
        const outcome = await this.indexer.sync(productId);
        await this.outbox.markProcessed(eventIds ?? [], new Date());
        return outcome;
      }
      case DISCOUNT_BOUNDARY_JOB:
        return this.indexer.sync((job.data as DiscountBoundaryJob).productId);
      case REINDEX_ALL_JOB: {
        const indexed = await this.indexer.reindexAll();
        this.logger.log({ indexed }, 'search reindex finished');
        return { indexed };
      }
      case RECONCILE_JOB:
        return this.reconciler.reconcile();
      default:
        this.logger.warn({ name: job.name }, 'unknown search job ignored');
        return undefined;
    }
  }

  @OnWorkerEvent('failed')
  async onFailed(job: Job | undefined, error: Error) {
    if (!job || job.attemptsMade < (job.opts.attempts ?? 1)) return;
    const data = job.data as Partial<SyncProductJob>;
    if (job.name === SYNC_PRODUCT_JOB && data.eventIds?.length) {
      await this.outbox.markFailed(data.eventIds, error.message, new Date()).catch((err: unknown) => this.logger.error({ err }, 'could not mark events failed'));
    }
    await this.alerts.syncFailed(job.name, data.productId ?? job.name, error.message);
  }
}
