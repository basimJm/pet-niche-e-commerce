import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { Mailer } from '../../shared/application/mailer.js';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { REDIS } from '../../shared/infrastructure/redis/redis.module.js';

const THROTTLE_KEY = 'search:alert:throttle';

/** Logs a sync failure that survived every retry and emails the admin, at most once per throttle window. */
@Injectable()
export class SearchAlerts {
  private readonly logger = new Logger(SearchAlerts.name);

  constructor(
    private readonly config: AppConfig,
    private readonly mailer: Mailer,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async syncFailed(job: string, reference: string, reason: string): Promise<void> {
    this.logger.error({ job, reference, reason }, 'search sync failed after all retries');
    const to = this.config.get('ADMIN_ALERT_EMAIL');
    if (!to) return;
    try {
      const window = this.config.get('SEARCH_ALERT_THROTTLE_MINUTES') * 60;
      const first = await this.redis.set(THROTTLE_KEY, '1', 'EX', window, 'NX');
      if (first !== 'OK') return;
      await this.mailer.send({
        to,
        subject: `[${this.config.get('BRAND_NAME_EN')}] Search sync is failing`,
        text: `A search sync job failed after all retries.\n\nJob: ${job}\nReference: ${reference}\nReason: ${reason}\n\nThe failed changes are retried automatically; if this persists, check Typesense and Redis. Further alerts are suppressed for ${this.config.get('SEARCH_ALERT_THROTTLE_MINUTES')} minutes.`,
      });
    } catch (error) {
      this.logger.error({ err: error }, 'could not send the search sync alert');
    }
  }
}
