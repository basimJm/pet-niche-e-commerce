import { Controller, Delete, Get, Param, Post, Put, Query, Req, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { AdminAuthGuard } from '../../auth/guards.js';
import { MediaService } from '../../media/application/media.service.js';
import type { Media } from '../../media/domain/media.js';
import { parseSort } from '../../shared/application/pagination.js';
import { PaginationService } from '../../shared/application/pagination.service.js';
import { ok, paginated } from '../../shared/presentation/http/api-result.js';
import { PaginationQueryDto } from '../../shared/presentation/http/pagination-query.dto.js';
import { QueryBoolean } from '../../shared/presentation/http/query-boolean.js';
import { IdParam } from '../catalog/catalog.dto.js';
import { z } from 'zod';
import { ApiData } from '../../shared/swagger/api-data.js';
import { PageMeta } from '../../shared/swagger/common-schemas.js';
import { AdminDeleted } from '../catalog/admin-views.schemas.js';
import { AdminMedia } from './admin-media.schemas.js';
import { SingleFileInterceptor, type UploadedRequest } from './upload.interceptor.js';

class MediaListQuery extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['image', 'video'] }) @IsOptional() @IsEnum(['image', 'video']) kind?: 'image' | 'video';
  @ApiPropertyOptional({ description: 'true = attached to a product or category.' }) @IsOptional() @QueryBoolean() attached?: boolean;
}

const FILE_BODY = {
  schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary' } } },
};

@ApiTags('Admin / Media')
@ApiBearerAuth()
@UseGuards(AdminAuthGuard)
@Controller('admin/media')
export class AdminMediaController {
  constructor(
    private readonly media: MediaService,
    private readonly pagination: PaginationService,
  ) {}

  private view(media: Media) {
    return { ...this.media.toView(media), attached: media.owner !== undefined, createdAt: media.createdAt.toISOString() };
  }

  @Post()
  @UseInterceptors(SingleFileInterceptor)
  @ApiConsumes('multipart/form-data')
  @ApiBody(FILE_BODY)
  @ApiData(AdminMedia, { status: 201 })
  @ApiOperation({
    summary: 'Upload an image (jpeg, png, webp) or product video (mp4, webm).',
    description:
      'Type is detected from the file content. Images are optimized to WebP at several sizes. Attach the returned `id` to a product or category; unattached files are removed after MEDIA_ORPHAN_TTL_HOURS.',
  })
  async upload(@Req() request: UploadedRequest) {
    return ok(this.view(await this.media.upload(request.file!.buffer)));
  }

  @Get()
  @ApiData(z.array(AdminMedia), { meta: PageMeta })
  @ApiOperation({ summary: 'List uploaded media.' })
  async list(@Query() q: MediaListQuery) {
    const page = this.pagination.resolve(q);
    const sort = parseSort(q.sort, { createdAt: 'createdAt' }, [{ field: 'createdAt', direction: -1 }]);
    const { items, total } = await this.media.list({ kind: q.kind, attached: q.attached }, page, sort);
    return paginated(items.map((m) => this.view(m)), this.pagination.meta(page, total));
  }

  @Get(':id')
  @ApiData(AdminMedia)
  @ApiOperation({ summary: 'Get one media item.' })
  async get(@Param() { id }: IdParam) {
    return ok(this.view(await this.media.get(id)));
  }

  @Put(':id/file')
  @UseInterceptors(SingleFileInterceptor)
  @ApiConsumes('multipart/form-data')
  @ApiBody(FILE_BODY)
  @ApiData(AdminMedia)
  @ApiOperation({
    summary: 'Replace the file, keeping the same media ID.',
    description: 'The new file is stored under new object keys (so the new URLs differ), then the old objects are deleted and purged from the CDN.',
  })
  async replace(@Param() { id }: IdParam, @Req() request: UploadedRequest) {
    return ok(this.view(await this.media.replace(id, request.file!.buffer)));
  }

  @Delete(':id')
  @ApiData(AdminDeleted)
  @ApiOperation({
    summary: 'Delete the record and its stored objects, and purge the CDN cache.',
    description: 'Returns 409 RESOURCE_IN_USE while the media is attached; detach it from the product or category first.',
  })
  async remove(@Param() { id }: IdParam) {
    await this.media.delete(id);
    return ok({ deleted: true });
  }
}
