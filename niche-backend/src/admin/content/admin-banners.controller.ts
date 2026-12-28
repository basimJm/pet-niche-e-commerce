import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsMongoId, IsOptional, IsString, Matches, Min, ValidateNested } from 'class-validator';
import { AdminAuthGuard } from '../../auth/guards.js';
import { BannerService } from '../../banners/application/banner.service.js';
import type { Banner } from '../../banners/domain/banner.js';
import { MediaService } from '../../media/application/media.service.js';
import type { MediaView } from '../../media/domain/media.js';
import { parseSort } from '../../shared/application/pagination.js';
import { PaginationService } from '../../shared/application/pagination.service.js';
import { ok, paginated } from '../../shared/presentation/http/api-result.js';
import { PaginationQueryDto } from '../../shared/presentation/http/pagination-query.dto.js';
import { QueryBoolean } from '../../shared/presentation/http/query-boolean.js';
import { IdParam, LocalizedDto } from '../catalog/catalog.dto.js';
import { z } from 'zod';
import { ApiData } from '../../shared/swagger/api-data.js';
import { PageMeta } from '../../shared/swagger/common-schemas.js';
import { AdminBanner, AdminBannerDeleted } from './admin-content.schemas.js';

// Relative paths (but not protocol-relative //host or /\host) or https URLs; javascript:, data: and http: are rejected.
const LINK = /^(\/(?![/\\])[^\s]{0,500}|https:\/\/[^\s]{1,500})$/;

class BannerBodyDto {
  @ApiProperty({ type: LocalizedDto }) @ValidateNested() @Type(() => LocalizedDto) title!: LocalizedDto;
  @ApiPropertyOptional({ type: LocalizedDto }) @IsOptional() @ValidateNested() @Type(() => LocalizedDto) subtitle?: LocalizedDto;
  @ApiProperty({ description: 'Id of an uploaded image (POST /admin/media).' }) @IsMongoId() imageId!: string;
  @ApiPropertyOptional({ type: LocalizedDto, description: 'Button label; needs ctaLink.' }) @IsOptional() @ValidateNested() @Type(() => LocalizedDto) ctaLabel?: LocalizedDto;
  @ApiPropertyOptional({ description: 'App path starting with "/" or a full https link, supplied by the admin.', example: '/categories/watches' })
  @IsOptional() @IsString() @Matches(LINK) ctaLink?: string;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortOrder?: number;
  @ApiPropertyOptional({ default: true }) @IsOptional() @IsBoolean() isActive?: boolean;
}

class BannerPatchDto {
  @ApiPropertyOptional({ type: LocalizedDto }) @IsOptional() @ValidateNested() @Type(() => LocalizedDto) title?: LocalizedDto;
  @ApiPropertyOptional({ type: LocalizedDto, nullable: true }) @IsOptional() @ValidateNested() @Type(() => LocalizedDto) subtitle?: LocalizedDto | null;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() imageId?: string;
  @ApiPropertyOptional({ type: LocalizedDto, nullable: true }) @IsOptional() @ValidateNested() @Type(() => LocalizedDto) ctaLabel?: LocalizedDto | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @Matches(LINK) ctaLink?: string | null;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortOrder?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

class BannerListQuery extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @QueryBoolean() isActive?: boolean;
}

const SORT_FIELDS = { sortOrder: 'sortOrder', createdAt: 'createdAt' };

const view = (banner: Banner, media: Map<string, MediaView>) => ({
  id: banner.id,
  title: banner.title,
  subtitle: banner.subtitle,
  imageId: banner.imageId,
  image: media.get(banner.imageId) ?? null,
  ctaLabel: banner.ctaLabel,
  ctaLink: banner.ctaLink,
  sortOrder: banner.sortOrder,
  isActive: banner.isActive,
  createdAt: banner.createdAt.toISOString(),
  updatedAt: banner.updatedAt.toISOString(),
});

@ApiTags('Admin / Banners')
@ApiBearerAuth()
@UseGuards(AdminAuthGuard)
@Controller('admin/banners')
export class AdminBannersController {
  constructor(
    private readonly banners: BannerService,
    private readonly media: MediaService,
    private readonly pagination: PaginationService,
  ) {}

  private async one(banner: Banner) {
    return view(banner, await this.media.views([banner.imageId]));
  }

  @Get()
  @ApiData(z.array(AdminBanner), { meta: PageMeta })
  @ApiOperation({ summary: 'List banners with filter and sorting (sortOrder, createdAt).' })
  async list(@Query() q: BannerListQuery) {
    const page = this.pagination.resolve(q);
    const sort = parseSort(q.sort, SORT_FIELDS, [{ field: 'sortOrder', direction: 1 }]);
    const { items, total } = await this.banners.list({ isActive: q.isActive }, page, sort);
    const media = await this.media.views(items.map((b) => b.imageId));
    return paginated(items.map((b) => view(b, media)), this.pagination.meta(page, total));
  }

  @Post()
  @ApiData(AdminBanner, { status: 201 })
  @ApiOperation({ summary: 'Create a banner.' })
  async create(@Body() dto: BannerBodyDto) {
    return ok(
      await this.one(
        await this.banners.create({
          title: dto.title,
          subtitle: dto.subtitle ?? null,
          imageId: dto.imageId,
          ctaLabel: dto.ctaLabel ?? null,
          ctaLink: dto.ctaLink ?? null,
          sortOrder: dto.sortOrder ?? 0,
          isActive: dto.isActive ?? true,
        }),
      ),
    );
  }

  @Get(':id')
  @ApiData(AdminBanner)
  @ApiOperation({ summary: 'Get a banner.' })
  async get(@Param() { id }: IdParam) {
    return ok(await this.one(await this.banners.get(id)));
  }

  @Patch(':id')
  @ApiData(AdminBanner)
  @ApiOperation({ summary: 'Update a banner. Send null for subtitle, ctaLabel and ctaLink together to remove the button.' })
  async update(@Param() { id }: IdParam, @Body() dto: BannerPatchDto) {
    const patch = Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined));
    return ok(await this.one(await this.banners.update(id, patch)));
  }

  @Delete(':id')
  @HttpCode(200)
  @ApiData(AdminBannerDeleted)
  @ApiOperation({ summary: 'Delete a banner and release its image.' })
  async remove(@Param() { id }: IdParam) {
    await this.banners.delete(id);
    return ok({ id, deleted: true });
  }
}
