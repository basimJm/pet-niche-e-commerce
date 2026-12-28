import { Body, Controller, Get, Param, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsString, MaxLength, ValidateBy, ValidateNested } from 'class-validator';
import { AdminAuthGuard } from '../../auth/guards.js';
import { PageService } from '../../pages/application/page.service.js';
import { PAGE_SLUGS, isSafeMarkdown, type Page, type PageSlug } from '../../pages/domain/page.js';
import { AppError } from '../../shared/domain/app-error.js';
import { ok } from '../../shared/presentation/http/api-result.js';
import { z } from 'zod';
import { ApiData } from '../../shared/swagger/api-data.js';
import { AdminPage } from './admin-content.schemas.js';

class PageSlugParam {
  @ApiProperty({ enum: PAGE_SLUGS }) @IsIn(PAGE_SLUGS) slug!: PageSlug;
}

/** Reading is lenient so an unknown slug is a 404, while writing keeps strict validation. */
class PageSlugLookup {
  @ApiProperty({ enum: PAGE_SLUGS }) @IsString() @MaxLength(60) slug!: string;
}

class PageTitleDto {
  @ApiProperty() @IsString() @MaxLength(200) ar!: string;
  @ApiProperty() @IsString() @MaxLength(200) en!: string;
}

const SafeMarkdown = () => ValidateBy({ name: 'safeMarkdown', validator: { validate: (value: unknown) => typeof value === 'string' && isSafeMarkdown(value) } });

class PageContentDto {
  @ApiProperty() @IsString() @MaxLength(50_000) @SafeMarkdown() ar!: string;
  @ApiProperty() @IsString() @MaxLength(50_000) @SafeMarkdown() en!: string;
}

class PageBodyDto {
  @ApiProperty({ type: PageTitleDto }) @ValidateNested() @Type(() => PageTitleDto) title!: PageTitleDto;
  @ApiProperty({ type: PageContentDto, description: 'Markdown. Both languages are needed to publish. Raw HTML tags and javascript:/data: links are rejected (VALIDATION_FAILED).' }) @ValidateNested() @Type(() => PageContentDto) content!: PageContentDto;
  @ApiProperty() @IsBoolean() isPublished!: boolean;
}

const view = (page: Page) => ({ slug: page.slug, title: page.title, content: page.content, isPublished: page.isPublished, exists: page.exists, updatedAt: page.updatedAt?.toISOString() ?? null });

@ApiTags('Admin / Pages')
@ApiBearerAuth()
@UseGuards(AdminAuthGuard)
@Controller('admin/pages')
export class AdminPagesController {
  constructor(private readonly pages: PageService) {}

  @Get()
  @ApiData(z.array(AdminPage))
  @ApiOperation({ summary: 'All static pages: contact, about, faq, shipping-policy, return-policy, privacy, terms. `exists` is false for a page not written yet.' })
  async list() {
    return ok((await this.pages.listAll()).map(view));
  }

  @Get(':slug')
  @ApiData(AdminPage)
  @ApiOperation({ summary: 'One page, published or not. An unknown slug is `404 RESOURCE_NOT_FOUND`.' })
  async get(@Param() { slug }: PageSlugLookup) {
    if (!(PAGE_SLUGS as readonly string[]).includes(slug)) throw new AppError('RESOURCE_NOT_FOUND');
    return ok(view(await this.pages.get(slug as PageSlug)));
  }

  @Put(':slug')
  @ApiData(AdminPage)
  @ApiOperation({ summary: 'Create or replace a page. Pages cannot be deleted; unpublish them instead.' })
  async save(@Param() { slug }: PageSlugParam, @Body() dto: PageBodyDto) {
    return ok(view(await this.pages.save(slug, dto)));
  }
}
