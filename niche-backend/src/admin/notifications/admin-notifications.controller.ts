import { z } from 'zod';
import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsObject, IsOptional, ValidateNested } from 'class-validator';
import { AdminAuthGuard, CurrentAdmin } from '../../auth/guards.js';
import type { Admin } from '../../admins/domain/admin.js';
import { BroadcastService } from '../../notifications/broadcast.service.js';
import { PaginationService } from '../../shared/application/pagination.service.js';
import { AppError } from '../../shared/domain/app-error.js';
import { ok, paginated } from '../../shared/presentation/http/api-result.js';
import { PaginationQueryDto } from '../../shared/presentation/http/pagination-query.dto.js';
import { IdParam, LocalizedDto } from '../catalog/catalog.dto.js';
import { ApiData } from '../../shared/swagger/api-data.js';
import { PageMeta } from '../../shared/swagger/common-schemas.js';
import { AdminNotificationBroadcast } from './admin-notifications.schemas.js';

class BroadcastDto {
  @ApiProperty({ type: LocalizedDto }) @ValidateNested() @Type(() => LocalizedDto) title!: LocalizedDto;
  @ApiProperty({ type: LocalizedDto }) @ValidateNested() @Type(() => LocalizedDto) body!: LocalizedDto;
  @ApiPropertyOptional({ description: 'Small string map the app can use, e.g. { "productId": "..." }.', example: { productId: '665f1c2e8a1b2c3d4e5f6a7b' } })
  @IsOptional() @IsObject() data?: Record<string, string>;
}

@ApiTags('Admin / Notifications')
@ApiBearerAuth()
@UseGuards(AdminAuthGuard)
@Controller('admin/notifications')
export class AdminNotificationsController {
  constructor(
    private readonly broadcasts: BroadcastService,
    private readonly pagination: PaginationService,
  ) {}

  @Post('broadcast')
  @HttpCode(202)
  @ApiData(AdminNotificationBroadcast, { status: 202 })
  @ApiOperation({ summary: 'Send an offer to every active customer. Delivery runs in the background; poll the broadcast for its status.' })
  async broadcast(@CurrentAdmin() admin: Admin, @Body() dto: BroadcastDto) {
    for (const [key, value] of Object.entries(dto.data ?? {})) {
      if (typeof value !== 'string' || value.length > 200 || key.length > 50) throw new AppError('VALIDATION_FAILED', { details: [{ field: 'data', rule: 'isString' }] });
    }
    return ok(await this.broadcasts.create(dto, admin.id));
  }

  @Get('broadcasts')
  @ApiData(z.array(AdminNotificationBroadcast), { meta: PageMeta })
  @ApiOperation({ summary: 'Past broadcasts, newest first.' })
  async list(@Query() q: PaginationQueryDto) {
    const page = this.pagination.resolve(q);
    const { items, total } = await this.broadcasts.list(page);
    return paginated(items, this.pagination.meta(page, total));
  }

  @Get('broadcasts/:id')
  @ApiData(AdminNotificationBroadcast)
  @ApiOperation({ summary: 'One broadcast with its delivery status (`pending`, `sending`, `sent`) and recipient count.' })
  async get(@Param() { id }: IdParam) {
    return ok(await this.broadcasts.get(id));
  }
}
