import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';
import { BannerService } from '../../banners/application/banner.service.js';
import { MediaService } from '../../media/application/media.service.js';
import { PageService } from '../../pages/application/page.service.js';
import { PaginationService } from '../../shared/application/pagination.service.js';
import { ok, paginated } from '../../shared/presentation/http/api-result.js';
import { PaginationQueryDto } from '../../shared/presentation/http/pagination-query.dto.js';
import { ApiData } from '../../shared/swagger/api-data.js';
import { z } from 'zod';
import { PageMeta } from '../../shared/swagger/common-schemas.js';
import { CustomerBanner, CustomerPage, CustomerPageLink } from './customer-content.schemas.js';

class PageSlugParam {
  @ApiProperty() @IsString() @Matches(/^[a-z-]{1,40}$/) slug!: string;
}

@ApiTags('Customer / Content')
@Controller('customer')
export class CustomerContentController {
  constructor(
    private readonly banners: BannerService,
    private readonly pages: PageService,
    private readonly media: MediaService,
    private readonly pagination: PaginationService,
  ) {}

  @Get('banners')
  @ApiData(z.array(CustomerBanner), { meta: PageMeta })
  @ApiOperation({ summary: 'Active home banners in display order.' })
  async listBanners(@Query() q: PaginationQueryDto) {
    const page = this.pagination.resolve(q);
    const { items, total } = await this.banners.list({ isActive: true }, page, [{ field: 'sortOrder', direction: 1 }]);
    const media = await this.media.views(items.map((b) => b.imageId));
    return paginated(
      items.map((b) => ({ id: b.id, title: b.title, subtitle: b.subtitle, image: media.get(b.imageId) ?? null, ctaLabel: b.ctaLabel, ctaLink: b.ctaLink })),
      this.pagination.meta(page, total),
    );
  }

  @Get('pages')
  @ApiData(z.array(CustomerPageLink))
  @ApiOperation({ summary: 'Published static pages (title only).' })
  async listPages() {
    return ok((await this.pages.listPublished()).map((p) => ({ slug: p.slug, title: p.title })));
  }

  @Get('pages/:slug')
  @ApiData(CustomerPage)
  @ApiOperation({ summary: 'A published page: contact, about, faq, shipping-policy, return-policy, privacy or terms.' })
  async page(@Param() { slug }: PageSlugParam) {
    const page = await this.pages.getPublished(slug);
    return ok({ slug: page.slug, title: page.title, content: page.content, updatedAt: page.updatedAt });
  }
}
