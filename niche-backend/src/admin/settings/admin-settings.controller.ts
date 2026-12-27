import { Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt } from 'class-validator';
import type { Admin } from '../../admins/domain/admin.js';
import { AdminAuthGuard, CurrentAdmin } from '../../auth/guards.js';
import { SettingsService } from '../../settings/application/settings.service.js';
import { ok } from '../../shared/presentation/http/api-result.js';

class UpdateSettingDto {
  @ApiProperty({ example: 30 }) @Type(() => Number) @IsInt() value!: number;
}

@ApiTags('Admin / Settings')
@ApiBearerAuth()
@UseGuards(AdminAuthGuard)
@Controller('admin/settings')
export class AdminSettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @ApiOperation({ summary: 'Every setting with its current value, default and allowed range.' })
  async list() {
    return ok(await this.settings.list());
  }

  @Patch(':key')
  @ApiOperation({ summary: 'Change one setting (e.g. search.popularWindowDays, cart.maxItemQuantity, order.minOrderValue).' })
  async update(@Param('key') key: string, @Body() dto: UpdateSettingDto, @CurrentAdmin() admin: Admin) {
    return ok(await this.settings.update(key, dto.value, admin.id));
  }
}
