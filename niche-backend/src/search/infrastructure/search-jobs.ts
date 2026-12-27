import type { JobsOptions } from 'bullmq';
import type { AppConfig } from '../../shared/config/app-config.module.js';

export const SYNC_PRODUCT_JOB = 'sync-product';
export const DISCOUNT_BOUNDARY_JOB = 'discount-boundary';
export const REINDEX_ALL_JOB = 'reindex-all';
export const RECONCILE_JOB = 'reconcile';
export const RECONCILE_SCHEDULER_ID = 'search-reconcile';

export interface SyncProductJob {
  productId: string;
  /** Outbox events this job settles once the product is indexed. */
  eventIds: string[];
}

export interface DiscountBoundaryJob {
  productId: string;
}

/** Retries with exponential backoff; failed jobs are kept for inspection. */
export const searchJobOptions = (config: AppConfig): JobsOptions => ({
  attempts: config.get('SEARCH_SYNC_ATTEMPTS'),
  backoff: { type: 'exponential', delay: config.get('SEARCH_SYNC_BACKOFF_MS') },
  removeOnComplete: true,
  removeOnFail: { count: 1000 },
});
