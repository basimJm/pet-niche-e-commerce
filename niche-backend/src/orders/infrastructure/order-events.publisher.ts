import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { OutboxPublisher, type OutboxEvent } from '../../shared/application/outbox.js';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { ORDERS_QUEUE } from '../../shared/infrastructure/queue/queue-names.js';
import { ORDER_CONFIRMED_EVENT, ORDER_STATUS_CHANGED_EVENT } from '../application/order-workflow.js';

export interface OrderJob {
  eventId: string;
  orderId: string;
  entryId?: string;
}

/** One job per outbox event; the event id in the job id keeps redelivery from duplicating work. */
@Injectable()
export class OrderEventsPublisher extends OutboxPublisher {
  readonly types = [ORDER_CONFIRMED_EVENT, ORDER_STATUS_CHANGED_EVENT];

  constructor(
    private readonly config: AppConfig,
    @InjectQueue(ORDERS_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async publish(events: OutboxEvent[]): Promise<string[]> {
    const jobs = events.map((event) => ({
      name: event.type,
      data: { eventId: event.id, orderId: event.aggregateId, entryId: event.payload.entryId as string | undefined } satisfies OrderJob,
      opts: {
        // The attempt number keeps a retried event from colliding with its kept failed job.
        jobId: `order-event-${event.id}-${event.attempts}`,
        attempts: this.config.get('ORDER_JOB_ATTEMPTS'),
        backoff: { type: 'exponential', delay: this.config.get('ORDER_JOB_BACKOFF_MS') },
        removeOnComplete: true,
        removeOnFail: false,
      },
    }));
    const ms = this.config.get('REDIS_CONNECT_TIMEOUT_MS');
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`queue did not answer within ${ms}ms`)), ms);
    });
    const work = this.queue.addBulk(jobs);
    work.catch(() => undefined);
    await Promise.race([work, timeout]).finally(() => clearTimeout(timer));
    return events.map((e) => e.id);
  }
}
