import { Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Queue } from 'bullmq';
import { AdminAuthGuard } from '../../auth/guards.js';
import { ProductService } from '../../products/application/product.service.js';
import { SearchEngine } from '../../search/application/search-engine.js';
import { SearchReconciler } from '../../search/application/search-reconciler.js';
import { SearchSyncStatus } from '../../search/application/search-sync-status.js';
import { REINDEX_ALL_JOB } from '../../search/infrastructure/search-jobs.js';
import { SEARCH_QUEUE } from '../../shared/infrastructure/queue/queue-names.js';
import { ok } from '../../shared/presentation/http/api-result.js';
import { ApiData } from '../../shared/swagger/api-data.js';
import { AdminSearchReconcileResult, AdminSearchReindexJob, AdminSearchStatus } from './admin-search.schemas.js';

@ApiTags('Admin / Search')
@ApiBearerAuth()
@UseGuards(AdminAuthGuard)
@Controller('admin/search')
export class AdminSearchController {
  constructor(
    private readonly engine: SearchEngine,
    private readonly products: ProductService,
    private readonly sync: SearchSyncStatus,
    private readonly reconciler: SearchReconciler,
    @InjectQueue(SEARCH_QUEUE) private readonly queue: Queue,
  ) {}

  @Get('status')
  @ApiData(AdminSearchStatus)
  @ApiOperation({ summary: 'Search engine health and index size compared with the catalog. Never fails when the engine is down.' })
  async status() {
    const published = await this.products.countPublished();
    const sync = await this.sync.get();
    try {
      const stats = await this.engine.stats();
      return ok({ engine: 'up', collection: stats.collection, indexedDocuments: stats.documents, publishedProducts: published, inSync: stats.documents === published && sync.status === 'ok', sync });
    } catch {
      return ok({ engine: 'down', collection: null, indexedDocuments: null, publishedProducts: published, inSync: false, sync });
    }
  }

  @Post('reconcile')
  @ApiData(AdminSearchReconcileResult, { status: 201 })
  @ApiOperation({ summary: 'Compare the index with the catalog now and repair every difference. Returns what was fixed.' })
  async reconcile() {
    return ok(await this.reconciler.reconcile());
  }

  @Post('reindex')
  @HttpCode(202)
  @ApiData(AdminSearchReindexJob, { status: 202 })
  @ApiOperation({ summary: 'Queue a full reindex. Only one reindex runs at a time.' })
  async reindex() {
    const job = await this.queue.add(REINDEX_ALL_JOB, {}, { jobId: REINDEX_ALL_JOB, removeOnComplete: true, removeOnFail: { count: 10 } });
    return ok({ jobId: job.id, status: 'queued' });
  }
}
