import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { PRODUCT_CHANGED_EVENT } from '../../products/application/product-change-notifier.js';
import { OutboxPublisher, type OutboxEvent } from '../../shared/application/outbox.js';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { SEARCH_QUEUE } from '../../shared/infrastructure/queue/queue-names.js';
import { searchJobOptions, SYNC_PRODUCT_JOB, type SyncProductJob } from './search-jobs.js';

/** Turns outbox events into BullMQ sync jobs, one per product however many events it has. */
@Injectable()
export class ProductChangedPublisher extends OutboxPublisher {
  readonly types = [PRODUCT_CHANGED_EVENT];

  constructor(
    private readonly config: AppConfig,
    @InjectQueue(SEARCH_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async publish(events: OutboxEvent[]): Promise<string[]> {
    const byProduct = new Map<string, OutboxEvent[]>();
    for (const event of events) byProduct.set(event.aggregateId, [...(byProduct.get(event.aggregateId) ?? []), event]);
    const options = searchJobOptions(this.config);
    // No fixed job id per product: a job already running would swallow a newer change.
    const jobs = [...byProduct].map(([productId, group]) => ({
      name: SYNC_PRODUCT_JOB,
      data: { productId, eventIds: group.map((e) => e.id) } satisfies SyncProductJob,
      opts: { ...options, jobId: `outbox-${group[0]!.id}-${group[0]!.attempts}` },
    }));
    await this.withTimeout(this.queue.addBulk(jobs));
    return events.map((e) => e.id);
  }

  private withTimeout<T>(work: Promise<T>): Promise<T> {
    const ms = this.config.get('REDIS_CONNECT_TIMEOUT_MS');
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`queue did not answer within ${ms}ms`)), ms);
    });
    work.catch(() => undefined);
    return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
  }
}
