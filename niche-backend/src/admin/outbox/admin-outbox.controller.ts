import { z } from 'zod';
import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsMongoId, IsOptional } from 'class-validator';
import { AdminAuthGuard } from '../../auth/guards.js';
import { Outbox } from '../../shared/application/outbox.js';
import { PaginationService } from '../../shared/application/pagination.service.js';
import { ok, paginated } from '../../shared/presentation/http/api-result.js';
import { PaginationQueryDto } from '../../shared/presentation/http/pagination-query.dto.js';
import { ApiData } from '../../shared/swagger/api-data.js';
import { PageMeta } from '../../shared/swagger/common-schemas.js';
import { AdminOutboxFailedEvent, AdminOutboxRetryResult } from './admin-outbox.schemas.js';

class RetryDto {
  @ApiPropertyOptional({ type: [String], description: 'Event ids to retry; omit to retry every failed event.' })
  @IsOptional() @IsArray() @ArrayMaxSize(500) @IsMongoId({ each: true }) ids?: string[];
}

@ApiTags('Admin / Outbox')
@ApiBearerAuth()
@UseGuards(AdminAuthGuard)
@Controller('admin/outbox')
export class AdminOutboxController {
  constructor(
    private readonly outbox: Outbox,
    private readonly pagination: PaginationService,
  ) {}

  @Get('failed')
  @ApiData(z.array(AdminOutboxFailedEvent), { meta: PageMeta })
  @ApiOperation({ summary: 'Events whose background processing failed after every retry, newest first.' })
  async failed(@Query() query: PaginationQueryDto) {
    const page = this.pagination.resolve(query);
    const { items, total } = await this.outbox.listFailed(page.skip, page.limit);
    return paginated(items, this.pagination.meta(page, total));
  }

  @Post('retry')
  @ApiData(AdminOutboxRetryResult, { status: 201 })
  @ApiOperation({ summary: 'Put failed events back in the queue. Safe to repeat: only failed events move and every job is idempotent.' })
  async retry(@Body() dto: RetryDto) {
    return ok({ retried: await this.outbox.retryFailed(dto.ids, new Date()) });
  }
}
