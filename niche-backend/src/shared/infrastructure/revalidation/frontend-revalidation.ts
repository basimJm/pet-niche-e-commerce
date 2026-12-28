import { Injectable, Logger } from '@nestjs/common';
import { Outbox } from '../../application/outbox.js';
import { AppConfig } from '../../config/app-config.module.js';

export const REVALIDATE_EVENT = 'frontend.revalidate';
export type RevalidationScope = 'banners' | 'categories' | 'products' | 'pages';

/**
 * Asks the storefront to refresh its cached pages after content changed. It only writes an outbox event; the
 * dispatcher calls REVALIDATE_URL later, so the admin request never waits for the storefront. Does nothing
 * when REVALIDATE_URL is not set.
 */
@Injectable()
export class FrontendRevalidation {
  private readonly logger = new Logger(FrontendRevalidation.name);

  constructor(
    private readonly config: AppConfig,
    private readonly outbox: Outbox,
  ) {}

  get enabled(): boolean {
    return Boolean(this.config.get('REVALIDATE_URL'));
  }

  /** Joins the unit of work in progress; throws if the event cannot be written. */
  async request(scope: RevalidationScope): Promise<void> {
    if (this.enabled) await this.outbox.append(REVALIDATE_EVENT, scope);
  }

  /** For changes outside a transaction: the data change already happened, so a failure here is logged, not raised. */
  async requestSafely(scope: RevalidationScope): Promise<void> {
    try {
      await this.request(scope);
    } catch (error) {
      this.logger.warn({ err: error, scope }, 'could not record a frontend revalidation request');
    }
  }
}
