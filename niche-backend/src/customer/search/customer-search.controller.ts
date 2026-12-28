import { Controller, Delete, Get, HttpCode, Param, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsMongoId, IsOptional, IsString, Min } from 'class-validator';
import { CurrentCustomer, CustomerAuthGuard, OptionalCustomerAuthGuard } from '../../auth/guards.js';
import type { AuthenticatedRequest } from '../../auth/auth-request.js';
import type { Customer } from '../../customers/domain/customer.js';
import { MediaService } from '../../media/application/media.service.js';
import { SearchHistoryService } from '../../search/application/search-history.service.js';
import type { SearchSort } from '../../search/application/search-engine.js';
import { SearchService } from '../../search/application/search.service.js';
import { PaginationService } from '../../shared/application/pagination.service.js';
import { AppError } from '../../shared/domain/app-error.js';
import { ok, paginated } from '../../shared/presentation/http/api-result.js';
import { PaginationQueryDto } from '../../shared/presentation/http/pagination-query.dto.js';
import { RateLimit } from '../../shared/presentation/http/rate-limit.guard.js';
import { customerProductCard } from '../catalog/customer-views.js';
import { ApiData } from '../../shared/swagger/api-data.js';
import { z } from 'zod';
import { Empty, pageMetaWith } from '../../shared/swagger/common-schemas.js';
import { CustomerProductCard } from '../catalog/customer-views.schemas.js';
import { CustomerRecentSearch, CustomerSearchSuggestion } from './customer-search.schemas.js';

const SORTS: Record<string, SearchSort> = {
  relevance: 'relevance',
  price: 'price_asc',
  '-price': 'price_desc',
  createdAt: 'newest',
  '-createdAt': 'newest',
};

class SearchQuery extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Search text (Arabic or English).' }) @IsString() q!: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() categoryId?: string;
  @ApiPropertyOptional({ description: 'Minimum sale price in fils.' }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) minPrice?: number;
  @ApiPropertyOptional({ description: 'Maximum sale price in fils.' }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) maxPrice?: number;
  @ApiPropertyOptional({ enum: ['in_stock', 'out_of_stock'] }) @IsOptional() @IsEnum(['in_stock', 'out_of_stock']) availability?: 'in_stock' | 'out_of_stock';
}

class SuggestQuery {
  @ApiPropertyOptional() @IsString() q!: string;
}

class RecentParam {
  @ApiProperty() @IsMongoId() id!: string;
}

@ApiTags('Customer / Search')
@Controller('customer/search')
export class CustomerSearchController {
  constructor(
    private readonly search: SearchService,
    private readonly history: SearchHistoryService,
    private readonly media: MediaService,
    private readonly pagination: PaginationService,
  ) {}

  @Get()
  @RateLimit('SEARCH')
  @UseGuards(OptionalCustomerAuthGuard)
  @ApiData(z.array(CustomerProductCard), { meta: pageMetaWith({ popularSearches: z.array(z.string()).optional() }) })
  @ApiOperation({
    summary: 'Search products. Sort: relevance (default), price, -price, createdAt, -createdAt. Optional bearer token records recent searches.',
  })
  async find(@Query() q: SearchQuery, @Req() request: AuthenticatedRequest) {
    const sort = q.sort === undefined ? 'relevance' : SORTS[q.sort];
    if (!sort) throw new AppError('VALIDATION_FAILED', { details: [{ field: 'sort', rule: 'isIn' }] });
    const page = this.pagination.resolve(q);
    const { items, total } = await this.search.search({
      q: q.q,
      categoryId: q.categoryId,
      minPrice: q.minPrice,
      maxPrice: q.maxPrice,
      availability: q.availability,
      sort,
      page: page.page,
      limit: page.limit,
      customerId: request.customer?.id,
    });
    const media = await this.media.views(items.flatMap((p) => p.mediaIds.slice(0, 1)));
    const result = paginated(items.map((p) => customerProductCard(p, media)), this.pagination.meta(page, total));
    if (total === 0) return ok(result.data, { meta: { ...result.meta, popularSearches: await this.history.popular() } });
    return result;
  }

  @Get('suggestions')
  @RateLimit('SEARCH')
  @ApiData(z.array(CustomerSearchSuggestion))
  @ApiOperation({ summary: 'Autocomplete: up to SEARCH_SUGGESTIONS_LIMIT products matching the typed prefix. Short input returns an empty list.' })
  async suggestions(@Query() { q }: SuggestQuery) {
    const items = await this.search.suggest(q);
    return ok(items.map((p) => ({ id: p.id, slug: p.slug, name: p.name })));
  }

  @Get('popular')
  @ApiData(z.array(z.string()))
  @ApiOperation({ summary: 'Most searched terms.' })
  async popular() {
    return ok(await this.history.popular());
  }

  @Get('recent')
  @UseGuards(CustomerAuthGuard)
  @ApiBearerAuth()
  @ApiData(z.array(CustomerRecentSearch))
  @ApiOperation({ summary: 'The signed-in customer’s recent searches, newest first.' })
  async recent(@CurrentCustomer() customer: Customer) {
    return ok(await this.history.recent(customer.id));
  }

  @Delete('recent')
  @HttpCode(200)
  @UseGuards(CustomerAuthGuard)
  @ApiBearerAuth()
  @ApiData(Empty)
  @ApiOperation({ summary: 'Clear all recent searches.' })
  async clear(@CurrentCustomer() customer: Customer) {
    await this.history.clearRecent(customer.id);
    return ok(null);
  }

  @Delete('recent/:id')
  @HttpCode(200)
  @UseGuards(CustomerAuthGuard)
  @ApiBearerAuth()
  @ApiData(Empty)
  @ApiOperation({ summary: 'Remove one recent search.' })
  async remove(@CurrentCustomer() customer: Customer, @Param() { id }: RecentParam) {
    if (!(await this.history.deleteRecent(customer.id, id))) throw new AppError('RESOURCE_NOT_FOUND');
    return ok(null);
  }
}
