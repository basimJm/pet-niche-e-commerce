import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';
import { AdminAuthGuard } from '../../auth/guards.js';
import { DashboardService } from '../../dashboard/dashboard.service.js';
import { FinanceService } from '../../finance/application/finance.service.js';
import { ok } from '../../shared/presentation/http/api-result.js';
import { BucketQuery, DayRangeQuery, resolveRange } from '../finance/report-range.js';
import { ApiData } from '../../shared/swagger/api-data.js';
import { AdminDashboardCards, AdminDashboardCardsMeta, AdminDashboardCharts, AdminDashboardChartsMeta } from './admin-dashboard.schemas.js';

class ChartsQuery extends BucketQuery {
  @ApiPropertyOptional({ description: 'Rows in top-N charts; defaults to DASHBOARD_TOP_ITEMS.' }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) top?: number;
}

@ApiTags('Admin / Dashboard')
@ApiBearerAuth()
@UseGuards(AdminAuthGuard)
@Controller('admin/dashboard')
export class AdminDashboardController {
  constructor(
    private readonly dashboard: DashboardService,
    private readonly finance: FinanceService,
  ) {}

  private range(q: DayRangeQuery) {
    const fallback = this.dashboard.defaultRange();
    return resolveRange(q.from ?? fallback.from, q.to ?? fallback.to, this.finance.timeZone);
  }

  @Get('cards')
  @ApiData(AdminDashboardCards, { meta: AdminDashboardCardsMeta })
  @ApiOperation({
    summary: 'Revenue (net sales), net profit, order counts by group, pending supplier payments and delivery settlements.',
    description: 'Revenue and profit count orders delivered in the range; order counts use their creation date; pending balances are all-time.',
  })
  async cards(@Query() q: DayRangeQuery) {
    const range = this.range(q);
    return ok(await this.dashboard.cards(range), { meta: { from: range.from, to: range.to, timeZone: this.finance.timeZone } });
  }

  @Get('charts')
  @ApiData(AdminDashboardCharts, { meta: AdminDashboardChartsMeta })
  @ApiOperation({
    summary: 'Revenue over time, orders over time, sales by product, sales by category, orders by status, profit vs supplier cost.',
    description: 'Buckets without activity are omitted.',
  })
  async charts(@Query() q: ChartsQuery) {
    const range = this.range(q);
    return ok(await this.dashboard.charts(range, q.bucket ?? 'day', q.top), { meta: { from: range.from, to: range.to } });
  }
}
