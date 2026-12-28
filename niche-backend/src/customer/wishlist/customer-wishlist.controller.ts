import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsMongoId } from 'class-validator';
import { CurrentCustomer, CustomerAuthGuard } from '../../auth/guards.js';
import type { Customer } from '../../customers/domain/customer.js';
import { MediaService } from '../../media/application/media.service.js';
import { PaginationService } from '../../shared/application/pagination.service.js';
import { ok, paginated } from '../../shared/presentation/http/api-result.js';
import { PaginationQueryDto } from '../../shared/presentation/http/pagination-query.dto.js';
import { WishlistService } from '../../wishlist/application/wishlist.service.js';
import { customerProductCard } from '../catalog/customer-views.js';
import { ApiData } from '../../shared/swagger/api-data.js';
import { z } from 'zod';
import { PageMeta } from '../../shared/swagger/common-schemas.js';
import { CustomerProductCard } from '../catalog/customer-views.schemas.js';
import { CustomerWishlistRemoved, CustomerWishlistSaved } from './customer-wishlist.schemas.js';

class AddToWishlistDto {
  @ApiProperty() @IsMongoId() productId!: string;
}

class ProductParam {
  @ApiProperty() @IsMongoId() productId!: string;
}

@ApiTags('Customer / Wishlist')
@ApiBearerAuth()
@UseGuards(CustomerAuthGuard)
@Controller('customer/wishlist')
export class CustomerWishlistController {
  constructor(
    private readonly wishlist: WishlistService,
    private readonly media: MediaService,
    private readonly pagination: PaginationService,
  ) {}

  @Get()
  @ApiData(z.array(CustomerProductCard), { meta: PageMeta })
  @ApiOperation({ summary: 'My saved products (newest first). Products that are no longer published are hidden.' })
  async list(@CurrentCustomer() customer: Customer, @Query() q: PaginationQueryDto) {
    const page = this.pagination.resolve(q);
    const { items, total } = await this.wishlist.list(customer.id, page);
    const media = await this.media.views(items.flatMap((p) => p.mediaIds.slice(0, 1)));
    return paginated(items.map((p) => customerProductCard(p, media)), this.pagination.meta(page, total));
  }

  @Post()
  @HttpCode(200)
  @ApiData(CustomerWishlistSaved)
  @ApiOperation({ summary: 'Save a product. Saving one that is already saved is not an error.' })
  async add(@CurrentCustomer() customer: Customer, @Body() dto: AddToWishlistDto) {
    await this.wishlist.add(customer.id, dto.productId);
    return ok({ saved: true });
  }

  @Delete(':productId')
  @ApiData(CustomerWishlistRemoved)
  @ApiOperation({ summary: 'Remove a saved product.' })
  async remove(@CurrentCustomer() customer: Customer, @Param() { productId }: ProductParam) {
    await this.wishlist.remove(customer.id, productId);
    return ok({ removed: true });
  }
}
