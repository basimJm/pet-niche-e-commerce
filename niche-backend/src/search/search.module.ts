import { BullModule, InjectQueue } from '@nestjs/bullmq';
import { Logger, Module, type OnModuleInit } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import type { Queue } from 'bullmq';
import { ProductsModule } from '../products/products.module.js';
import { AppConfig } from '../shared/config/app-config.module.js';
import { OutboxPublishers } from '../shared/infrastructure/outbox/outbox-dispatcher.js';
import { SEARCH_QUEUE } from '../shared/infrastructure/queue/queue-names.js';
import { DiscountScheduler } from './application/discount-scheduler.js';
import { SearchEngine } from './application/search-engine.js';
import { SearchHistoryRepository } from './application/search-history.repository.js';
import { SearchHistoryService } from './application/search-history.service.js';
import { SearchIndexer } from './application/search-indexer.js';
import { SearchReconciler } from './application/search-reconciler.js';
import { SearchSyncStatus } from './application/search-sync-status.js';
import { SearchService } from './application/search.service.js';
import { BullDiscountScheduler } from './infrastructure/bull-discount-scheduler.js';
import { MongoSearchHistoryRepository } from './infrastructure/mongo-search-history.repository.js';
import { ProductChangedPublisher } from './infrastructure/product-changed.publisher.js';
import { RecentSearchDoc, RecentSearchSchema, SearchTermDoc, SearchTermSchema } from './infrastructure/search-history.schema.js';
import { SearchAlerts } from './infrastructure/search-alerts.js';
import { RECONCILE_JOB, RECONCILE_SCHEDULER_ID, searchJobOptions } from './infrastructure/search-jobs.js';
import { SearchProcessor } from './infrastructure/search.processor.js';
import { TypesenseSearchEngine } from './infrastructure/typesense-search-engine.js';

@Module({
  imports: [
    ProductsModule,
    BullModule.registerQueue({ name: SEARCH_QUEUE }),
    MongooseModule.forFeature([
      { name: SearchTermDoc.name, schema: SearchTermSchema },
      { name: RecentSearchDoc.name, schema: RecentSearchSchema },
    ]),
  ],
  providers: [
    SearchService,
    SearchIndexer,
    SearchReconciler,
    SearchSyncStatus,
    SearchHistoryService,
    SearchProcessor,
    SearchAlerts,
    ProductChangedPublisher,
    { provide: SearchEngine, useClass: TypesenseSearchEngine },
    { provide: DiscountScheduler, useClass: BullDiscountScheduler },
    { provide: SearchHistoryRepository, useClass: MongoSearchHistoryRepository },
  ],
  exports: [SearchService, SearchIndexer, SearchReconciler, SearchSyncStatus, SearchHistoryService, SearchEngine, BullModule],
})
export class SearchModule implements OnModuleInit {
  private readonly logger = new Logger(SearchModule.name);

  constructor(
    private readonly config: AppConfig,
    private readonly publishers: OutboxPublishers,
    private readonly publisher: ProductChangedPublisher,
    @InjectQueue(SEARCH_QUEUE) private readonly queue: Queue,
  ) {}

  onModuleInit() {
    this.publishers.register(this.publisher);
    if (this.config.get('NODE_ENV') === 'test') return;
    // A job scheduler is stored in Redis, so only one instance runs each tick. Not awaited: Redis may be down at boot.
    void this.queue
      .upsertJobScheduler(
        RECONCILE_SCHEDULER_ID,
        { every: this.config.get('SEARCH_RECONCILE_INTERVAL_MINUTES') * 60_000 },
        { name: RECONCILE_JOB, opts: { ...searchJobOptions(this.config), attempts: 1 } },
      )
      .catch((err: unknown) => this.logger.error({ err }, 'could not schedule the hourly search reconcile'));
  }
}
