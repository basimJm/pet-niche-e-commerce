import { z } from 'zod';
import { Body, Controller, Delete, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import type { Admin } from '../../admins/domain/admin.js';
import { AdminAuthGuard, CurrentAdmin } from '../../auth/guards.js';
import { FinanceService, type SettlementStatus } from '../../finance/application/finance.service.js';
import { PaginationService } from '../../shared/application/pagination.service.js';
import { parseSort } from '../../shared/application/pagination.js';
import { ok } from '../../shared/presentation/http/api-result.js';
import { BucketQuery, PagedDayRangeQuery, resolveOptionalRange, resolveRange } from './report-range.js';
import { DashboardService } from '../../dashboard/dashboard.service.js';
import { ApiData } from '../../shared/swagger/api-data.js';
import { AdminFinanceReport, AdminFinanceReportMeta, AdminFinanceSupplierPayable, AdminFinanceShipmentSettlement, AdminFinanceNetSettlement, AdminFinancePayablesMeta, AdminFinanceShipmentsMeta } from './admin-finance.schemas.js';

class OrderRefParam {
  @ApiProperty({ description: 'Order id or order number.' }) @IsString() @MaxLength(40) orderId!: string;
}
class PayParams extends OrderRefParam {
  @ApiProperty() @IsMongoId() supplierId!: string;
}
class ShipmentParams extends OrderRefParam {
  @ApiProperty() @IsString() @MaxLength(40) attemptId!: string;
}

class PayableQuery extends PagedDayRangeQuery {
  @ApiPropertyOptional() @IsOptional() @IsMongoId() supplierId?: string;
  @ApiPropertyOptional({ enum: ['PENDING', 'SETTLED'] }) @IsOptional() @IsEnum(['PENDING', 'SETTLED']) status?: SettlementStatus;
}
class CompanyParam {
  @ApiProperty() @IsMongoId() companyId!: string;
}
class NetDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string;
}
class ShipmentQuery extends PagedDayRangeQuery {
  @ApiPropertyOptional() @IsOptional() @IsMongoId() companyId?: string;
  @ApiPropertyOptional({ enum: ['RECEIVE', 'PAY'], description: 'RECEIVE: delivered shipments. PAY: failed attempts whose cost the store owes the company.' }) @IsOptional() @IsEnum(['RECEIVE', 'PAY']) direction?: 'RECEIVE' | 'PAY';
  @ApiPropertyOptional({ enum: ['PENDING', 'SETTLED'] }) @IsOptional() @IsEnum(['PENDING', 'SETTLED']) status?: SettlementStatus;
}

class PayDto {
  @ApiPropertyOptional({ description: 'Fils actually paid; defaults to the amount due.' }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(1_000_000_000) amount?: number;
  @ApiPropertyOptional({ description: 'Bank/CliQ/wallet reference.' }) @IsOptional() @IsString() @MaxLength(100) reference?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string;
}
class ReceiveDto {
  @ApiPropertyOptional({ description: 'Fils actually received; defaults to the expected amount.' }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(1_000_000_000) amount?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string;
}

const SORT = { deliveredAt: 'deliveredAt' };
const sortDirection = (sort?: string) => parseSort(sort, SORT, [{ field: 'deliveredAt', direction: -1 }])[0]?.direction;

@ApiTags('Admin / Finance')
@ApiBearerAuth()
@UseGuards(AdminAuthGuard)
@Controller('admin/finance')
export class AdminFinanceController {
  constructor(
    private readonly finance: FinanceService,
    private readonly dashboard: DashboardService,
    private readonly pagination: PaginationService,
  ) {}

  @Get('report')
  @ApiData(AdminFinanceReport, { meta: AdminFinanceReportMeta })
  @ApiOperation({
    summary: 'Gross/net sales, shipping revenue, refunds, supplier cost, delivery cost, profit, returns and a time series.',
    description: 'Dates are local days in the report time zone (Asia/Amman by default). Defaults to the last DASHBOARD_DEFAULT_RANGE_DAYS days.',
  })
  async report(@Query() q: BucketQuery) {
    const days = q.from && q.to ? { from: q.from, to: q.to } : this.dashboard.defaultRange();
    const range = resolveRange(q.from ?? days.from, q.to ?? days.to, this.finance.timeZone);
    const report = await this.finance.report(range, q.bucket ?? 'day');
    return ok(report, { meta: { from: range.from, to: range.to, timeZone: this.finance.timeZone } });
  }

  @Get('supplier-payments')
  @ApiData(z.array(AdminFinanceSupplierPayable), { meta: AdminFinancePayablesMeta })
  @ApiOperation({ summary: 'Amounts owed to suppliers per (order, supplier) for delivered orders, with status and the pending total.' })
  async payables(@Query() q: PayableQuery) {
    const page = this.pagination.resolve(q);
    const range = resolveOptionalRange(q.from, q.to, this.finance.timeZone);
    const { items, total, pending } = await this.finance.listSupplierPayables({ supplierId: q.supplierId, status: q.status, ...range }, page, sortDirection(q.sort));
    return ok(items, { meta: { ...this.pagination.meta(page, total), pending } });
  }

  @Post('supplier-payments/:orderId/:supplierId')
  @ApiData(AdminFinanceSupplierPayable, { status: 201 })
  @ApiOperation({ summary: 'Record that the supplier was paid for this order.', description: '422 FINANCE_NOT_SETTLEABLE before delivery; 409 FINANCE_ALREADY_SETTLED when already recorded.' })
  async pay(@Param() { orderId, supplierId }: PayParams, @Body() dto: PayDto, @CurrentAdmin() admin: Admin) {
    return ok(await this.finance.markSupplierPaid(orderId, supplierId, admin.id, dto));
  }

  @Delete('supplier-payments/:orderId/:supplierId')
  @ApiData(AdminFinanceSupplierPayable)
  @ApiOperation({ summary: 'Undo a recorded supplier payment (back to pending).' })
  async unpay(@Param() { orderId, supplierId }: PayParams) {
    return ok(await this.finance.undoSupplierPayment(orderId, supplierId));
  }

  @Get('delivery-settlements')
  @ApiData(z.array(AdminFinanceShipmentSettlement), { meta: AdminFinanceShipmentsMeta })
  @ApiOperation({ summary: 'Delivered shipments (company hands over cash) and failed attempts (store owes the company its cost), with status and pending balances.' })
  async shipments(@Query() q: ShipmentQuery) {
    const page = this.pagination.resolve(q);
    const range = resolveOptionalRange(q.from, q.to, this.finance.timeZone);
    const { items, total, pending } = await this.finance.listShipmentSettlements({ companyId: q.companyId, status: q.status, direction: q.direction, ...range }, page, sortDirection(q.sort));
    return ok(items, { meta: { ...this.pagination.meta(page, total), pending } });
  }

  @Post('delivery-settlements/:orderId/:attemptId')
  @ApiData(AdminFinanceShipmentSettlement, { status: 201 })
  @ApiOperation({ summary: 'Record that the company handed over the money of this shipment, or that the store paid the cost of a failed attempt.', description: '422 FINANCE_NOT_SETTLEABLE unless the attempt was delivered or failed with a cost; 409 FINANCE_ALREADY_SETTLED when already recorded.' })
  async receive(@Param() { orderId, attemptId }: ShipmentParams, @Body() dto: ReceiveDto, @CurrentAdmin() admin: Admin) {
    return ok(await this.finance.markShipmentReceived(orderId, attemptId, admin.id, dto));
  }

  @Post('delivery-companies/:companyId/net-settlement')
  @ApiData(AdminFinanceNetSettlement, { status: 201 })
  @ApiOperation({
    summary: 'Settle every pending shipment and failed-attempt charge of one company at once, netted.',
    description: 'Returns { shipments, failedAttempts, received, paid, net }. net > 0: the company hands over that amount; net < 0: the store pays the company. Profit is never changed by settling.',
  })
  async net(@Param() { companyId }: CompanyParam, @Body() dto: NetDto, @CurrentAdmin() admin: Admin) {
    return ok(await this.finance.netCompany(companyId, admin.id, dto));
  }

  @Delete('delivery-settlements/:orderId/:attemptId')
  @ApiData(AdminFinanceShipmentSettlement)
  @ApiOperation({ summary: 'Undo a recorded settlement (back to pending).' })
  async unreceive(@Param() { orderId, attemptId }: ShipmentParams) {
    return ok(await this.finance.undoShipmentSettlement(orderId, attemptId));
  }
}
