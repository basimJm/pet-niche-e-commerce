import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { AppConfig } from '../../config/app-config.module.js';
import { Outbox, OutboxPublisher, type OutboxEvent } from '../../application/outbox.js';

const MAX_RETRY_DELAY_MS = 60_000;

/** Lets feature modules plug in the consumer for their event types. */
@Injectable()
export class OutboxPublishers {
  private readonly publishers: OutboxPublisher[] = [];

  register(publisher: OutboxPublisher) {
    this.publishers.push(publisher);
  }

  for(type: string): OutboxPublisher | undefined {
    return this.publishers.find((p) => p.types.includes(type));
  }
}

/**
 * Polls the outbox and hands events to their publishers. If a publisher fails (Redis down, queue
 * unreachable) the events go back to pending and are retried, so nothing is lost while a dependency is down.
 */
@Injectable()
export class OutboxDispatcher implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxDispatcher.name);
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;
  private lastPurge = 0;

  constructor(
    private readonly config: AppConfig,
    private readonly outbox: Outbox,
    private readonly publishers: OutboxPublishers,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.tick(), this.config.get('OUTBOX_POLL_INTERVAL_MS'));
    this.timer.unref();
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.running;
  }

  /** One polling round; rounds never overlap. Also callable directly (tests, shutdown flush). */
  tick(now = new Date()): Promise<void> {
    this.running ??= this.round(now).finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  private async round(now: Date) {
    try {
      await this.outbox.requeueStuck(
        new Date(now.getTime() - this.config.get('OUTBOX_STALE_SECONDS') * 1000),
        new Date(now.getTime() - this.config.get('OUTBOX_FAILED_RETRY_SECONDS') * 1000),
        now,
      );
      const events = await this.outbox.claimPending(this.config.get('OUTBOX_BATCH_SIZE'), now);
      const byType = new Map<string, OutboxEvent[]>();
      for (const event of events) byType.set(event.type, [...(byType.get(event.type) ?? []), event]);
      for (const [type, batch] of byType) await this.dispatch(type, batch);
      await this.purgeOccasionally(now);
    } catch (error) {
      this.logger.error({ err: error }, 'outbox round failed');
    }
  }

  private async dispatch(type: string, batch: OutboxEvent[]) {
    const publisher = this.publishers.for(type);
    let done: string[] = [];
    if (publisher) {
      try {
        done = await publisher.publish(batch);
      } catch (error) {
        this.logger.warn({ err: error, type, events: batch.length }, 'outbox publish failed; events stay pending');
      }
    }
    const remaining = batch.filter((e) => !done.includes(e.id));
    await this.outbox.markDispatched(done, new Date());
    if (remaining.length) {
      const delay = Math.min(MAX_RETRY_DELAY_MS, this.config.get('OUTBOX_POLL_INTERVAL_MS') * 2);
      await this.outbox.release(remaining.map((e) => e.id), new Date(Date.now() + delay));
    }
  }

  private async purgeOccasionally(now: Date) {
    if (now.getTime() - this.lastPurge < 3_600_000) return;
    this.lastPurge = now.getTime();
    const before = new Date(now.getTime() - this.config.get('OUTBOX_RETENTION_DAYS') * 86_400_000);
    await this.outbox.purgeProcessed(before);
  }
}
