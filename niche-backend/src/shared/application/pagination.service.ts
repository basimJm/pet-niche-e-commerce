import { Injectable } from '@nestjs/common';
import { AppConfig } from '../config/app-config.module.js';
import { pageMeta, resolvePage, type PageRequest } from './pagination.js';

@Injectable()
export class PaginationService {
  constructor(private readonly config: AppConfig) {}

  resolve(query: { page?: number; limit?: number }): PageRequest {
    return resolvePage(query, {
      defaultLimit: this.config.get('PAGINATION_DEFAULT_LIMIT'),
      maxLimit: this.config.get('PAGINATION_MAX_LIMIT'),
    });
  }

  meta(request: PageRequest, total: number) {
    return pageMeta(request, total);
  }
}
