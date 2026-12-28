import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { Outbox, OutboxPublisher, type OutboxEvent } from '../../application/outbox.js';
import { AppConfig } from '../../config/app-config.module.js';
import { OutboxPublishers } from '../outbox/outbox-dispatcher.js';
import { REVALIDATE_EVENT } from './frontend-revalidation.js';

/**
 * Sends one `POST REVALIDATE_URL` with the `x-revalidate-secret` header for a whole batch of events (no body).
 * Success marks the events processed. A failure throws, so the dispatcher releases them and tries again; after
 * REVALIDATE_MAX_ATTEMPTS the events are marked failed (visible in the admin outbox, retried again later).
 * The secret and the URL's query string are never logged.
 */
@Injectable()
export class RevalidationPublisher extends OutboxPublisher implements OnModuleInit {
  readonly types = [REVALIDATE_EVENT];
  private readonly logger = new Logger(RevalidationPublisher.name);

  constructor(
    private readonly config: AppConfig,
    private readonly outbox: Outbox,
    private readonly publishers: OutboxPublishers,
  ) {
    super();
  }

  onModuleInit() {
    this.publishers.register(this);
  }

  async publish(events: OutboxEvent[]): Promise<string[]> {
    const ids = events.map((e) => e.id);
    const url = this.config.get('REVALIDATE_URL');
    const secret = this.config.get('REVALIDATE_SECRET');
    if (!url || !secret) {
      // Turned off after the events were written: nothing to deliver.
      await this.outbox.markProcessed(ids, new Date());
      return ids;
    }
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'x-revalidate-secret': secret },
        redirect: 'error',
        signal: AbortSignal.timeout(this.config.get('REVALIDATE_TIMEOUT_MS')),
      });
      if (!response.ok) throw new Error(`storefront answered ${response.status}`);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'request failed';
      const exhausted = events.every((e) => e.attempts >= this.config.get('REVALIDATE_MAX_ATTEMPTS'));
      this.logger.warn({ target: new URL(url).origin + new URL(url).pathname, reason, attempts: events[0]?.attempts }, 'frontend revalidation failed');
      if (!exhausted) throw new Error(reason);
      await this.outbox.markFailed(ids, reason, new Date());
      return ids;
    }
    await this.outbox.markProcessed(ids, new Date());
    return ids;
  }
}
