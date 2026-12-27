import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { OutboxPublisher, type OutboxEvent } from '../shared/application/outbox.js';
import { AppConfig } from '../shared/config/app-config.module.js';
import { NOTIFICATIONS_QUEUE } from '../shared/infrastructure/queue/queue-names.js';
import { BROADCAST_EVENT } from './broadcast.service.js';

export interface BroadcastJob {
  eventId: string;
  broadcastId: string;
}

@Injectable()
export class BroadcastPublisher extends OutboxPublisher {
  readonly types = [BROADCAST_EVENT];

  constructor(
    private readonly config: AppConfig,
    @InjectQueue(NOTIFICATIONS_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async publish(events: OutboxEvent[]): Promise<string[]> {
    const jobs = events.map((event) => ({
      name: event.type,
      data: { eventId: event.id, broadcastId: event.aggregateId } satisfies BroadcastJob,
      opts: {
        jobId: `broadcast-event-${event.id}-${event.attempts}`,
        attempts: this.config.get('NOTIFICATION_JOB_ATTEMPTS'),
        backoff: { type: 'exponential', delay: this.config.get('NOTIFICATION_JOB_BACKOFF_MS') },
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
