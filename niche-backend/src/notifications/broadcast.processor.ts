import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { Outbox } from '../shared/application/outbox.js';
import { FailureAlerts } from '../shared/infrastructure/alerts/failure-alerts.js';
import { NOTIFICATIONS_QUEUE } from '../shared/infrastructure/queue/queue-names.js';
import type { BroadcastJob } from './broadcast.publisher.js';
import { BroadcastService } from './broadcast.service.js';

@Processor(NOTIFICATIONS_QUEUE)
export class BroadcastProcessor extends WorkerHost {
  private readonly logger = new Logger(BroadcastProcessor.name);

  constructor(
    private readonly broadcasts: BroadcastService,
    private readonly outbox: Outbox,
    private readonly alerts: FailureAlerts,
  ) {
    super();
  }

  async process(job: Job<BroadcastJob>): Promise<void> {
    await this.broadcasts.deliver(job.data.broadcastId);
    await this.outbox.markProcessed([job.data.eventId], new Date());
  }

  @OnWorkerEvent('failed')
  async onFailed(job: Job<BroadcastJob> | undefined, error: Error) {
    if (!job || job.attemptsMade < (job.opts.attempts ?? 1)) return;
    await this.outbox.markFailed([job.data.eventId], error.message, new Date()).catch((err: unknown) => this.logger.error({ err }, 'could not mark the broadcast event failed'));
    await this.alerts.jobFailed('notifications', job.name, job.data.broadcastId, error.message);
  }
}
