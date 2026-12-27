import { Injectable } from '@nestjs/common';
import { PRODUCT_CHANGED_EVENT } from '../../products/application/product-change-notifier.js';
import { Outbox } from '../../shared/application/outbox.js';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { SearchEngine } from './search-engine.js';
import { SearchReconciler, type ReconcileResult } from './search-reconciler.js';

export interface SearchSyncStatusView {
  status: 'ok' | 'degraded';
  engine: 'up' | 'down';
  pendingEvents: number;
  inFlightEvents: number;
  failedEvents: number;
  oldestUnprocessedSeconds: number;
  lagWarnSeconds: number;
  lastReconcile: ReconcileResult | null;
}

/** Search sync health. Reading it never fails, so it is safe to expose in health checks. */
@Injectable()
export class SearchSyncStatus {
  constructor(
    private readonly config: AppConfig,
    private readonly outbox: Outbox,
    private readonly engine: SearchEngine,
    private readonly reconciler: SearchReconciler,
  ) {}

  async get(now = new Date()): Promise<SearchSyncStatusView> {
    const [stats, engineUp, lastReconcile] = await Promise.all([
      this.outbox.stats(PRODUCT_CHANGED_EVENT, now),
      this.engine.stats().then(() => true, () => false),
      this.reconciler.lastResult(),
    ]);
    const lagWarnSeconds = this.config.get('SEARCH_SYNC_LAG_WARN_SECONDS');
    const healthy = engineUp && stats.failed === 0 && stats.oldestUnprocessedSeconds <= lagWarnSeconds;
    return {
      status: healthy ? 'ok' : 'degraded',
      engine: engineUp ? 'up' : 'down',
      pendingEvents: stats.pending,
      inFlightEvents: stats.dispatched,
      failedEvents: stats.failed,
      oldestUnprocessedSeconds: stats.oldestUnprocessedSeconds,
      lagWarnSeconds,
      lastReconcile,
    };
  }
}
