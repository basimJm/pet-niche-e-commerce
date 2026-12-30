import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Admin } from '../../admins/domain/admin.js';
import { AdminAuthGuard, CurrentAdmin } from '../../auth/guards.js';
import { productMediaIds } from '../../customer/catalog/customer-views.js';
import { MediaService } from '../../media/application/media.service.js';
import type { ProductDraft } from '../../products/application/product.service.js';
import { ProductService } from '../../products/application/product.service.js';
import type { ProductPatch, VariantPatch } from '../../products/application/product.repository.js';
import type { Discount, Product } from '../../products/domain/product.js';
import { parseSort } from '../../shared/application/pagination.js';
import { PaginationService } from '../../shared/application/pagination.service.js';
import { ok, paginated } from '../../shared/presentation/http/api-result.js';
import { z } from 'zod';
import { ApiData } from '../../shared/swagger/api-data.js';
import { PageMeta } from '../../shared/swagger/common-schemas.js';
import { adminProductView } from './admin-views.js';
import { AdminDeleted, AdminProduct } from './admin-views.schemas.js';
import {
  CreateProductDto,
  DiscountDto,
  IdParam,
  ProductListQuery,
  StatusDto,
  UpdateProductDto,
  VariantDto,
  VariantParams,
  VariantPatchDto,
} from './catalog.dto.js';

const SORT_FIELDS = { createdAt: 'createdAt', updatedAt: 'updatedAt', price: 'price' };

const toDiscount = (dto: DiscountDto): Discount => ({
  type: dto.type,
  value: dto.value,
  startsAt: dto.startsAt ? new Date(dto.startsAt) : undefined,
  endsAt: dto.endsAt ? new Date(dto.endsAt) : undefined,
});

const toVariant = (dto: VariantDto) => ({
  sku: dto.sku,
  color: dto.color,
  size: dto.size,
  quantity: dto.quantity,
  imageIds: dto.imageIds ?? [],
});

@ApiTags('Admin / Products')
@ApiBearerAuth()
@UseGuards(AdminAuthGuard)
@Controller('admin/products')
export class AdminProductsController {
  constructor(
    private readonly products: ProductService,
    private readonly media: MediaService,
    private readonly pagination: PaginationService,
  ) {}

  private async view(product: Product) {
    return adminProductView(product, await this.media.views(productMediaIds([product])));
  }

  @Get()
  @ApiData(z.array(AdminProduct), { meta: PageMeta })
  @ApiOperation({ summary: 'List products (all statuses) with filters and sorting.' })
  async list(@Query() q: ProductListQuery) {
    const page = this.pagination.resolve(q);
    const sort = parseSort(q.sort, SORT_FIELDS, [{ field: 'createdAt', direction: -1 }]);
    const { items, total } = await this.products.list(
      {
        statuses: q.status ? [q.status] : undefined,
        categoryId: q.categoryId,
        supplierId: q.supplierId,
        minPrice: q.minPrice,
        maxPrice: q.maxPrice,
        availability: q.availability,
        isRecommended: q.isRecommended,
        search: q.search,
      },
      page,
      sort,
    );
    const media = await this.media.views(items.flatMap((p) => p.mediaIds.slice(0, 1)));
    return paginated(items.map((p) => adminProductView(p, media)), this.pagination.meta(page, total));
  }

  @Post()
  @ApiData(AdminProduct, { status: 201 })
  @ApiOperation({ summary: 'Create a product with its variants. Starts as a draft unless a status is given.' })
  async create(@Body() dto: CreateProductDto) {
    const draft: ProductDraft = {
      name: dto.name,
      description: dto.description,
      slug: dto.slug,
      categoryId: dto.categoryId,
      supplierId: dto.supplierId,
      status: dto.status,
      price: dto.price,
      supplierCost: dto.supplierCost,
      discount: dto.discount ? toDiscount(dto.discount) : undefined,
      isRecommended: dto.isRecommended ?? false,
      seo: dto.seo,
      mediaIds: dto.mediaIds ?? [],
      videoId: dto.videoId,
      variants: dto.variants.map(toVariant),
    };
    return ok(await this.view(await this.products.create(draft)));
  }

  @Get(':id')
  @ApiData(AdminProduct)
  @ApiOperation({ summary: 'Product detail including supplier, cost and stock per variant.' })
  async get(@Param() { id }: IdParam) {
    return ok(await this.view(await this.products.get(id)));
  }

  @Patch(':id')
  @ApiData(AdminProduct)
  @ApiOperation({ summary: 'Update product fields. `null` clears supplierId, videoId or discount. Status has its own endpoint.' })
  async update(@Param() { id }: IdParam, @Body() dto: UpdateProductDto) {
    const { discount, ...rest } = dto;
    const patch: ProductPatch = { ...rest };
    if (discount !== undefined) patch.discount = discount === null ? null : toDiscount(discount);
    return ok(await this.view(await this.products.update(id, patch)));
  }

  @Patch(':id/status')
  @ApiData(AdminProduct)
  @ApiOperation({ summary: 'Change status. Publishing needs a supplier, a variant and an image.' })
  async status(@Param() { id }: IdParam, @Body() dto: StatusDto) {
    return ok(await this.view(await this.products.setStatus(id, dto.status)));
  }

  @Delete(':id')
  @ApiData(AdminDeleted)
  @ApiOperation({ summary: 'Delete a draft product. Published products must be archived instead.' })
  async remove(@Param() { id }: IdParam) {
    await this.products.delete(id);
    return ok({ deleted: true });
  }

  @Post(':id/variants')
  @ApiData(AdminProduct, { status: 201 })
  @ApiOperation({ summary: 'Add a variant.' })
  async addVariant(@Param() { id }: IdParam, @Body() dto: VariantDto) {
    return ok(await this.view(await this.products.addVariant(id, toVariant(dto))));
  }

  @Patch(':id/variants/:variantId')
  @ApiData(AdminProduct)
  @ApiOperation({ summary: 'Update a variant (attributes, quantity, images). `null` clears sku, color or size.' })
  async updateVariant(@CurrentAdmin() admin: Admin, @Param() { id, variantId }: VariantParams, @Body() dto: VariantPatchDto) {
    const { available, ...patch } = dto;
    const change: VariantPatch = { ...(patch as VariantPatch), ...((available ?? patch.quantity) === undefined ? {} : { quantity: available ?? patch.quantity }) };
    return ok(await this.view(await this.products.updateVariant(id, variantId, change, { type: 'admin', id: admin.id })));
  }

  @Delete(':id/variants/:variantId')
  @ApiData(AdminProduct)
  @ApiOperation({ summary: 'Remove a variant. A product keeps at least one.' })
  async removeVariant(@Param() { id, variantId }: VariantParams) {
    return ok(await this.view(await this.products.removeVariant(id, variantId)));
  }
}
