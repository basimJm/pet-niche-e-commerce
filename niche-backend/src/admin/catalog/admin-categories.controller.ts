import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminAuthGuard } from '../../auth/guards.js';
import { CategoryService } from '../../categories/application/category.service.js';
import { MediaService } from '../../media/application/media.service.js';
import { parseSort } from '../../shared/application/pagination.js';
import { PaginationService } from '../../shared/application/pagination.service.js';
import { ok, paginated } from '../../shared/presentation/http/api-result.js';
import { z } from 'zod';
import { ApiData } from '../../shared/swagger/api-data.js';
import { PageMeta } from '../../shared/swagger/common-schemas.js';
import { adminCategoryView } from './admin-views.js';
import { AdminCategory, AdminDeleted } from './admin-views.schemas.js';
import { CategoryBodyDto, CategoryListQuery, CategoryPatchDto, IdParam } from './catalog.dto.js';

const SORT_FIELDS = { sortOrder: 'sortOrder', createdAt: 'createdAt', name: 'name.en' };

@ApiTags('Admin / Categories')
@ApiBearerAuth()
@UseGuards(AdminAuthGuard)
@Controller('admin/categories')
export class AdminCategoriesController {
  constructor(
    private readonly categories: CategoryService,
    private readonly media: MediaService,
    private readonly pagination: PaginationService,
  ) {}

  private async view(category: Parameters<typeof adminCategoryView>[0]) {
    return adminCategoryView(category, await this.media.views(category.imageId ? [category.imageId] : []));
  }

  @Get()
  @ApiData(z.array(AdminCategory), { meta: PageMeta })
  @ApiOperation({ summary: 'List categories with search, filter and sorting.' })
  async list(@Query() q: CategoryListQuery) {
    const page = this.pagination.resolve(q);
    const sort = parseSort(q.sort, SORT_FIELDS, [{ field: 'sortOrder', direction: 1 }, { field: 'name.en', direction: 1 }]);
    const { items, total } = await this.categories.list({ isActive: q.isActive, search: q.search }, page, sort);
    const media = await this.media.views(items.flatMap((c) => (c.imageId ? [c.imageId] : [])));
    return paginated(items.map((c) => adminCategoryView(c, media)), this.pagination.meta(page, total));
  }

  @Post()
  @ApiData(AdminCategory, { status: 201 })
  @ApiOperation({ summary: 'Create a category. The slug is generated from the English name when omitted.' })
  async create(@Body() dto: CategoryBodyDto) {
    return ok(
      await this.view(
        await this.categories.create({
          name: dto.name,
          description: dto.description,
          slug: dto.slug,
          imageId: dto.imageId,
          sortOrder: dto.sortOrder ?? 0,
          isActive: dto.isActive ?? true,
        }),
      ),
    );
  }

  @Get(':id')
  @ApiData(AdminCategory)
  @ApiOperation({ summary: 'Get a category.' })
  async get(@Param() { id }: IdParam) {
    return ok(await this.view(await this.categories.get(id)));
  }

  @Patch(':id')
  @ApiData(AdminCategory)
  @ApiOperation({ summary: 'Update a category.' })
  async update(@Param() { id }: IdParam, @Body() dto: CategoryPatchDto) {
    return ok(await this.view(await this.categories.update(id, dto)));
  }

  @Delete(':id')
  @ApiData(AdminDeleted)
  @ApiOperation({ summary: 'Delete a category that has no products.' })
  async remove(@Param() { id }: IdParam) {
    await this.categories.delete(id);
    return ok({ deleted: true });
  }
}
