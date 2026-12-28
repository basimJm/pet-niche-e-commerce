import { Controller, Get, Param, Query, Req, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { z } from 'zod';
import { IsEnum, IsInt, IsMongoId, IsOptional, IsString, Matches, Min } from 'class-validator';
import { OptionalCustomerAuthGuard } from '../../auth/guards.js';
import type { AuthenticatedRequest } from '../../auth/auth-request.js';
import { CategoryService } from '../../categories/application/category.service.js';
import { MediaService } from '../../media/application/media.service.js';
import { ProductService } from '../../products/application/product.service.js';
import type { ProductFilter } from '../../products/application/product.repository.js';
import { parseSort, resolvePage } from '../../shared/application/pagination.js';
import { PaginationService } from '../../shared/application/pagination.service.js';
import { ok, paginated } from '../../shared/presentation/http/api-result.js';
import { PaginationQueryDto } from '../../shared/presentation/http/pagination-query.dto.js';
import { CustomerCategory, CustomerProduct, CustomerProductCard, CustomerSitemapProduct } from './customer-views.schemas.js';
import { CatalogHomeService } from './catalog-home.service.js';
import { ApiData } from '../../shared/swagger/api-data.js';
import { PageMeta } from '../../shared/swagger/common-schemas.js';
import { customerCategoryView, customerProductCard, customerProductView, productMediaIds } from './customer-views.js';

class ProductSlugParam {
  @ApiProperty() @IsString() @Matches(/^[A-Za-z0-9-]{1,100}$/) idOrSlug!: string;
}

class ProductListQuery extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsMongoId() categoryId?: string;
  @ApiPropertyOptional({ description: 'Category slug (alternative to categoryId).' }) @IsOptional() @IsString() @Matches(/^[a-z0-9-]{1,100}$/) categorySlug?: string;
  @ApiPropertyOptional({ description: 'Minimum sale price in fils.' }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) minPrice?: number;
  @ApiPropertyOptional({ description: 'Maximum sale price in fils.' }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) maxPrice?: number;
  @ApiPropertyOptional({ enum: ['in_stock', 'out_of_stock'] }) @IsOptional() @IsEnum(['in_stock', 'out_of_stock']) availability?: 'in_stock' | 'out_of_stock';
}

/** Sitemap pages: one page of this size covers the catalog of a niche store (a sitemap file holds at most 50,000 URLs). */
const SITEMAP_DEFAULT_LIMIT = 5000;
const SITEMAP_MAX_LIMIT = 5000;

class SitemapQuery {
  @ApiPropertyOptional({ minimum: 1, default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional({ minimum: 1, maximum: SITEMAP_MAX_LIMIT, default: SITEMAP_DEFAULT_LIMIT }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) limit?: number;
}

const SORT_FIELDS = { createdAt: 'createdAt', price: 'salePrice' };

@ApiTags('Customer / Catalog')
@Controller('customer')
export class CustomerCatalogController {
  constructor(
    private readonly categories: CategoryService,
    private readonly products: ProductService,
    private readonly media: MediaService,
    private readonly pagination: PaginationService,
    private readonly home: CatalogHomeService,
  ) {}

  @Get('categories')
  @ApiOperation({ summary: 'Active categories in display order.' })
  @ApiData(z.array(CustomerCategory), { meta: PageMeta })
  async listCategories(@Query() q: PaginationQueryDto) {
    const page = this.pagination.resolve(q);
    const { items, total } = await this.categories.list({ isActive: true }, page, [
      { field: 'sortOrder', direction: 1 },
      { field: 'name.en', direction: 1 },
    ]);
    const media = await this.media.views(items.flatMap((c) => (c.imageId ? [c.imageId] : [])));
    return paginated(items.map((c) => customerCategoryView(c, media)), this.pagination.meta(page, total));
  }

  @Get('categories/:idOrSlug')
  @ApiOperation({ summary: 'One active category by id or slug.' })
  @ApiData(CustomerCategory)
  async category(@Param() { idOrSlug }: ProductSlugParam) {
    const category = await this.categories.getActive(idOrSlug);
    const media = await this.media.views(category.imageId ? [category.imageId] : []);
    return ok(customerCategoryView(category, media));
  }

  private async listProducts(q: ProductListQuery, defaultSort: string) {
    const page = this.pagination.resolve(q);
    const sort = parseSort(q.sort, SORT_FIELDS, parseSort(defaultSort, SORT_FIELDS, []));
    const filter: ProductFilter = {
      categoryId: q.categoryId,
      minPrice: q.minPrice,
      maxPrice: q.maxPrice,
      availability: q.availability,
    };
    if (q.categorySlug) {
      const category = await this.categories.getActive(q.categorySlug);
      filter.categoryId = category.id;
    }
    const { items, total } = await this.products.listPublic(filter, page, sort);
    const media = await this.media.views(items.flatMap((p) => p.mediaIds.slice(0, 1)));
    return paginated(items.map((p) => customerProductCard(p, media)), this.pagination.meta(page, total));
  }

  @Get('products')
  @ApiOperation({ summary: 'Product cards with filters (category, price range, availability) and sorting (createdAt, price).' })
  @ApiData(z.array(CustomerProductCard), { meta: PageMeta })
  list(@Query() q: ProductListQuery) {
    return this.listProducts(q, '-createdAt');
  }

  @Get('sitemap/products')
  @ApiOperation({ summary: 'Slug and last update of every published product for the sitemap, ordered by slug. Up to 5000 per page; no prices, costs or supplier data.' })
  @ApiData(z.array(CustomerSitemapProduct), { meta: PageMeta })
  async sitemapProducts(@Query() q: SitemapQuery) {
    const page = resolvePage(q, { defaultLimit: SITEMAP_DEFAULT_LIMIT, maxLimit: SITEMAP_MAX_LIMIT });
    const { items, total } = await this.products.listPublic({}, page, [{ field: 'slug', direction: 1 }]);
    return paginated(items.map((p) => ({ slug: p.slug, updatedAt: p.updatedAt })), this.pagination.meta(page, total));
  }

  @Get('products/new-arrivals')
  @ApiOperation({ summary: 'Newest products first.' })
  @ApiData(z.array(CustomerProductCard), { meta: PageMeta })
  newArrivals(@Query() q: ProductListQuery) {
    q.sort = undefined;
    return this.listProducts(q, '-createdAt');
  }

  private async cards(items: Awaited<ReturnType<CatalogHomeService['bestSellers']>>) {
    const media = await this.media.views(items.flatMap((p) => p.mediaIds.slice(0, 1)));
    return ok(items.map((p) => customerProductCard(p, media)));
  }

  @Get('products/best-sellers')
  @ApiOperation({ summary: 'Best sellers: units in delivered orders over the admin-set window (setting catalog.bestSellersWindowDays), most sold first. Not paginated.' })
  @ApiData(z.array(CustomerProductCard))
  async bestSellers() {
    return this.cards(await this.home.bestSellers());
  }

  @Get('products/recommended')
  @UseGuards(OptionalCustomerAuthGuard)
  @ApiOperation({ summary: 'Recommended products. Guests get admin-flagged products; a signed-in customer (optional bearer token) also gets products from the categories of past orders and wishlist. Not paginated.' })
  @ApiData(z.array(CustomerProductCard))
  async recommended(@Req() request: AuthenticatedRequest) {
    return this.cards(await this.home.recommended(request.customer?.id));
  }

  @Get('products/:idOrSlug')
  @ApiOperation({ summary: 'Product detail. Draft and archived products return 404.' })
  @ApiData(CustomerProduct)
  async product(@Param() { idOrSlug }: ProductSlugParam) {
    const product = await this.products.getPublic(idOrSlug);
    const media = await this.media.views(productMediaIds([product]));
    return ok(customerProductView(product, media));
  }

  @Get('products/:idOrSlug/related')
  @ApiOperation({ summary: 'Other products from the same category.' })
  @ApiData(z.array(CustomerProductCard))
  async related(@Param() { idOrSlug }: ProductSlugParam) {
    const product = await this.products.getPublic(idOrSlug);
    const items = await this.products.related(product);
    const media = await this.media.views(items.flatMap((p) => p.mediaIds.slice(0, 1)));
    return ok(items.map((p) => customerProductCard(p, media)));
  }
}
