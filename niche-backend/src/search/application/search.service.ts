import { Injectable } from '@nestjs/common';
import { ProductService } from '../../products/application/product.service.js';
import type { Product } from '../../products/domain/product.js';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { AppError } from '../../shared/domain/app-error.js';
import { normalizeText } from '../domain/text.js';
import { SearchEngine, type SearchSort } from './search-engine.js';
import { SearchHistoryService } from './search-history.service.js';

export interface SearchRequest {
  q: string;
  categoryId?: string;
  minPrice?: number;
  maxPrice?: number;
  availability?: 'in_stock' | 'out_of_stock';
  sort: SearchSort;
  page: number;
  limit: number;
  customerId?: string;
}

@Injectable()
export class SearchService {
  constructor(
    private readonly config: AppConfig,
    private readonly engine: SearchEngine,
    private readonly products: ProductService,
    private readonly history: SearchHistoryService,
  ) {}

  /** Results come from the engine as ids and are rebuilt from the database, so prices are never stale. */
  async search(request: SearchRequest): Promise<{ items: Product[]; total: number }> {
    const term = normalizeText(request.q);
    if (term.length < this.config.get('SEARCH_MIN_QUERY_LENGTH')) {
      throw new AppError('VALIDATION_FAILED', { details: [{ field: 'q', rule: 'minLength' }] });
    }
    if (term.length > this.config.get('SEARCH_MAX_QUERY_LENGTH')) {
      throw new AppError('VALIDATION_FAILED', { details: [{ field: 'q', rule: 'maxLength' }] });
    }
    const result = await this.engine.search({
      q: term,
      mode: 'full',
      categoryId: request.categoryId,
      minPrice: request.minPrice,
      maxPrice: request.maxPrice,
      availability: request.availability,
      sort: request.sort,
      page: request.page,
      perPage: request.limit,
    });
    const items = await this.products.getPublicByIds(result.ids);
    if (request.page === 1 && result.total > 0) {
      await this.history.record(term, request.q.trim().replace(/\s+/g, ' '), request.customerId);
    }
    return { items, total: result.total };
  }

  /** Autocomplete on product names. Short input returns nothing instead of an error. */
  async suggest(q: string): Promise<Product[]> {
    const term = normalizeText(q);
    if (term.length < this.config.get('SEARCH_MIN_QUERY_LENGTH')) return [];
    const result = await this.engine.search({
      q: term.slice(0, this.config.get('SEARCH_MAX_QUERY_LENGTH')),
      mode: 'autocomplete',
      sort: 'relevance',
      page: 1,
      perPage: this.config.get('SEARCH_SUGGESTIONS_LIMIT'),
    });
    return this.products.getPublicByIds(result.ids);
  }
}
