import { Body, Controller, Get, HttpCode, Param, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { CurrentCustomer, CustomerAuthGuard } from '../../auth/guards.js';
import type { Customer } from '../../customers/domain/customer.js';
import { ReviewService } from '../../reviews/application/review.service.js';
import { ownReviewListItemView, ownReviewView, publicReviewView } from '../../reviews/presentation/review-views.js';
import { parseSort } from '../../shared/application/pagination.js';
import { PaginationService } from '../../shared/application/pagination.service.js';
import { ok, paginated } from '../../shared/presentation/http/api-result.js';
import { PaginationQueryDto } from '../../shared/presentation/http/pagination-query.dto.js';
import { ApiData } from '../../shared/swagger/api-data.js';
import { z } from 'zod';
import { pageMetaWith, PageMeta } from '../../shared/swagger/common-schemas.js';
import { CustomerOwnReview, CustomerOwnReviewListItem, CustomerRatingSummary, CustomerReview } from './customer-reviews.schemas.js';

class ProductRef {
  @ApiProperty() @IsString() @Matches(/^[A-Za-z0-9-]{1,100}$/) idOrSlug!: string;
}

class ReviewListQuery extends PaginationQueryDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 5 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(5) rating?: number;
}

class ReviewBodyDto {
  @ApiProperty({ minimum: 1, maximum: 5, example: 5 }) @Type(() => Number) @IsInt() @Min(1) @Max(5) rating!: number;
  @ApiPropertyOptional({ description: 'Maximum length is REVIEW_COMMENT_MAX_LENGTH.', example: 'Great quality.' }) @IsOptional() @IsString() @MaxLength(10_000) comment?: string;
}

const SORT_FIELDS = { createdAt: 'createdAt', rating: 'rating' };

@ApiTags('Customer / Reviews')
@Controller('customer')
export class CustomerReviewsController {
  constructor(
    private readonly reviews: ReviewService,
    private readonly pagination: PaginationService,
  ) {}

  @Get('products/:idOrSlug/reviews')
  @ApiData(z.array(CustomerReview), { meta: pageMetaWith({ summary: CustomerRatingSummary }) })
  @ApiOperation({ summary: 'Visible reviews of a product. `meta.summary` has the average, count and 1-5 distribution.' })
  async list(@Param() { idOrSlug }: ProductRef, @Query() q: ReviewListQuery) {
    const page = this.pagination.resolve(q);
    const sort = parseSort(q.sort, SORT_FIELDS, [{ field: 'createdAt', direction: -1 }]);
    const { items, total, summary } = await this.reviews.listForProduct(idOrSlug, { rating: q.rating }, page, sort);
    const result = paginated(items.map((i) => publicReviewView(i.review, i.verifiedBuyer)), this.pagination.meta(page, total));
    return ok(result.data, { meta: { ...result.meta, summary } });
  }

  @Put('products/:idOrSlug/reviews/me')
  @HttpCode(200)
  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @ApiData(CustomerOwnReview, { meta: z.strictObject({ created: z.boolean(), summary: CustomerRatingSummary }) })
  @ApiOperation({ summary: 'Create or edit my review of a product (one per product). Reviews cannot be deleted.' })
  async submit(@CurrentCustomer() customer: Customer, @Param() { idOrSlug }: ProductRef, @Body() dto: ReviewBodyDto) {
    const { review, created, summary } = await this.reviews.submit(customer, idOrSlug, dto);
    return ok(ownReviewView(review), { meta: { created, summary } });
  }

  @Get('products/:idOrSlug/reviews/me')
  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @ApiData(CustomerOwnReview)
  @ApiOperation({ summary: 'My review of a product; 404 when I have not reviewed it.' })
  async mine(@CurrentCustomer() customer: Customer, @Param() { idOrSlug }: ProductRef) {
    return ok(ownReviewView(await this.reviews.mine(customer.id, idOrSlug)));
  }

  @Get('reviews')
  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @ApiData(z.array(CustomerOwnReviewListItem), { meta: PageMeta })
  @ApiOperation({ summary: 'All my reviews, newest first. `hidden` tells me when the store has hidden one.' })
  async listMine(@CurrentCustomer() customer: Customer, @Query() q: PaginationQueryDto) {
    const page = this.pagination.resolve(q);
    const { items, total } = await this.reviews.listMine(customer.id, page);
    return paginated(items.map((i) => ownReviewListItemView(i.review, i.product)), this.pagination.meta(page, total));
  }
}
