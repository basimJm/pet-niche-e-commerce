import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import type { Product } from '../../products/domain/product.js';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { SEARCH_QUEUE } from '../../shared/infrastructure/queue/queue-names.js';
import { DiscountScheduler } from '../application/discount-scheduler.js';
import { DISCOUNT_BOUNDARY_JOB, searchJobOptions, type DiscountBoundaryJob } from './search-jobs.js';

/** BullMQ rejects longer delays; the hourly reconcile re-plans anything further out. */
const MAX_DELAY_MS = 2 ** 31 - 1;

export const startJobId = (productId: string) => `discount-start-${productId}`;
export const endJobId = (productId: string) => `discount-end-${productId}`;

@Injectable()
export class BullDiscountScheduler extends DiscountScheduler {
  private readonly logger = new Logger(BullDiscountScheduler.name);

  constructor(
    private readonly config: AppConfig,
    @InjectQueue(SEARCH_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async schedule(product: Product, now = new Date()) {
    await this.clear(product.id);
    const buffer = this.config.get('SEARCH_DISCOUNT_JOB_BUFFER_MS');
    const boundaries = [
      { at: product.discount?.startsAt, id: startJobId(product.id) },
      { at: product.discount?.endsAt, id: endJobId(product.id) },
    ];
    for (const { at, id } of boundaries) {
      if (!at) continue;
      const delay = at.getTime() - now.getTime() + buffer;
      if (delay <= buffer || delay > MAX_DELAY_MS) continue;
      await this.queue.add(DISCOUNT_BOUNDARY_JOB, { productId: product.id } satisfies DiscountBoundaryJob, {
        ...searchJobOptions(this.config),
        jobId: id,
        delay,
      });
    }
  }

  async clear(productId: string) {
    for (const id of [startJobId(productId), endJobId(productId)]) {
      try {
        await (await this.queue.getJob(id))?.remove();
      } catch (error) {
        // An active job cannot be removed; it is about to finish and the hourly reconcile re-plans.
        this.logger.debug({ err: error, id }, 'discount job could not be removed');
      }
    }
  }
}
