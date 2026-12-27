import { Injectable, Logger } from '@nestjs/common';
import { SettingsService } from '../../settings/application/settings.service.js';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { SearchHistoryRepository, type RecentSearch } from './search-history.repository.js';

@Injectable()
export class SearchHistoryService {
  private readonly logger = new Logger(SearchHistoryService.name);

  constructor(
    private readonly config: AppConfig,
    private readonly repo: SearchHistoryRepository,
    private readonly settings: SettingsService,
  ) {}

  /**
   * Counts a search that found something (popular searches) and, for a signed-in customer, keeps
   * it in their recent list. Never fails the search itself.
   */
  async record(term: string, display: string, customerId?: string): Promise<void> {
    try {
      await this.repo.incrementTerm(term, new Date());
      if (customerId) await this.repo.saveRecent(customerId, term, display, this.config.get('SEARCH_RECENT_LIMIT'));
    } catch (error) {
      this.logger.warn({ err: error }, 'could not record search history');
    }
  }

  /** Terms searched during the rolling window (days, from settings), most searched first. */
  async popular(now = new Date()): Promise<string[]> {
    const days = await this.settings.get('search.popularWindowDays');
    const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const rows = await this.repo.popularTerms(this.config.get('SEARCH_POPULAR_LIMIT'), new Date(today - (days - 1) * 86_400_000));
    return rows.map((r) => r.term);
  }

  recent(customerId: string): Promise<RecentSearch[]> {
    return this.repo.listRecent(customerId, this.config.get('SEARCH_RECENT_LIMIT'));
  }

  deleteRecent(customerId: string, id: string) {
    return this.repo.deleteRecent(customerId, id);
  }

  clearRecent(customerId: string) {
    return this.repo.clearRecent(customerId);
  }
}
