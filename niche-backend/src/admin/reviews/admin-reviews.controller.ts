import { z } from 'zod';
import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { AdminAuthGuard } from '../../auth/guards.js';
import { ReviewService } from '../../reviews/application/review.service.js';
import { adminReviewView } from '../../reviews/presentation/review-views.js';
import { parseSort } from '../../shared/application/pagination.js';
import { PaginationService } from '../../shared/application/pagination.service.js';
import { ok, paginated } from '../../shared/presentation/http/api-result.js';
import { PaginationQueryDto } from '../../shared/presentation/http/pagination-query.dto.js';
import { QueryBoolean } from '../../shared/presentation/http/query-boolean.js';
import { IdParam } from '../catalog/catalog.dto.js';
import { ApiData } from '../../shared/swagger/api-data.js';
import { PageMeta } from '../../shared/swagger/common-schemas.js';
import { AdminReview } from './admin-reviews.schemas.js';

class AdminReviewListQuery extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsMongoId() productId?: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() customerId?: string;
  @ApiPropertyOptional({ minimum: 1, maximum: 5 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(5) rating?: number;
  @ApiPropertyOptional() @IsOptional() @QueryBoolean() hidden?: boolean;
  @ApiPropertyOptional({ description: 'Comment or author name.' }) @IsOptional() @IsString() @MaxLength(100) search?: string;
}

class HideReviewDto {
  @ApiPropertyOptional({ description: 'Internal note; never shown to customers.' }) @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

const SORT_FIELDS = { createdAt: 'createdAt', rating: 'rating' };

@ApiTags('Admin / Reviews')
@ApiBearerAuth()
@UseGuards(AdminAuthGuard)
@Controller('admin/reviews')
export class AdminReviewsController {
  constructor(
    private readonly reviews: ReviewService,
    private readonly pagination: PaginationService,
  ) {}

  @Get()
  @ApiData(z.array(AdminReview), { meta: PageMeta })
  @ApiOperation({ summary: 'List reviews, hidden ones included, with filters and sorting (createdAt, rating).' })
  async list(@Query() q: AdminReviewListQuery) {
    const page = this.pagination.resolve(q);
    const sort = parseSort(q.sort, SORT_FIELDS, [{ field: 'createdAt', direction: -1 }]);
    const { items, total } = await this.reviews.listAdmin({ productId: q.productId, customerId: q.customerId, rating: q.rating, hidden: q.hidden, search: q.search }, page, sort);
    return paginated(items.map((i) => adminReviewView(i.review, i.verifiedBuyer, i.product)), this.pagination.meta(page, total));
  }

  @Get(':id')
  @ApiData(AdminReview)
  @ApiOperation({ summary: 'One review.' })
  async get(@Param() { id }: IdParam) {
    const review = await this.reviews.get(id);
    return ok(adminReviewView(review, undefined, await this.reviews.productRef(review)));
  }

  @Post(':id/hide')
  @HttpCode(200)
  @ApiData(AdminReview)
  @ApiOperation({ summary: 'Hide a review. It leaves the product page, the average and the count.' })
  async hide(@Param() { id }: IdParam, @Body() dto: HideReviewDto) {
    const review = await this.reviews.setHidden(id, true, dto.reason);
    return ok(adminReviewView(review, undefined, await this.reviews.productRef(review)));
  }

  @Post(':id/unhide')
  @HttpCode(200)
  @ApiData(AdminReview)
  @ApiOperation({ summary: 'Show a hidden review again.' })
  async unhide(@Param() { id }: IdParam) {
    const review = await this.reviews.setHidden(id, false);
    return ok(adminReviewView(review, undefined, await this.reviews.productRef(review)));
  }
}
