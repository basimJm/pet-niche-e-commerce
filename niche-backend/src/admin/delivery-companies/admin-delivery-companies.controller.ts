import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsEmail, IsEnum, IsInt, IsMongoId, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { AdminAuthGuard } from '../../auth/guards.js';
import { DeliveryCompanyService } from '../../delivery-companies/application/delivery-company.service.js';
import type { DeliveryCompany } from '../../delivery-companies/domain/delivery-company.js';
import { FinanceService, type SettlementStatus } from '../../finance/application/finance.service.js';
import { parseSort } from '../../shared/application/pagination.js';
import { PaginationService } from '../../shared/application/pagination.service.js';
import { ok, paginated } from '../../shared/presentation/http/api-result.js';
import { PaginationQueryDto } from '../../shared/presentation/http/pagination-query.dto.js';
import { QueryBoolean } from '../../shared/presentation/http/query-boolean.js';
import { IdParam } from '../catalog/catalog.dto.js';
import { PagedDayRangeQuery, resolveOptionalRange } from '../finance/report-range.js';
import { z } from 'zod';
import { ApiData } from '../../shared/swagger/api-data.js';
import { PageMeta, pageMetaWith } from '../../shared/swagger/common-schemas.js';
import { AdminDeleted } from '../catalog/admin-views.schemas.js';
import {
  AdminDeliveryBalance,
  AdminDeliveryCompany,
  AdminDeliveryCompanyDetail,
  AdminDeliverySettlement,
} from './admin-delivery-companies.schemas.js';

const PHONE = /^\+?[0-9]{7,15}$/;

class CompanyBodyDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(200) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) contactPerson?: string;
  @ApiPropertyOptional({ example: '+962791234567' }) @IsOptional() @Matches(PHONE) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional({ default: true }) @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional({ description: 'Private notes.' }) @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

class CompanyPatchDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(1) @MaxLength(200) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) contactPerson?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(PHONE) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

class CompanyListQuery extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @QueryBoolean() isActive?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) search?: string;
}

class ZoneParams extends IdParam {
  @ApiProperty() @IsMongoId() areaId!: string;
}

class ZoneCostDto {
  @ApiProperty({ example: 2000, description: 'What the company charges the store for this area, in fils.' })
  @Type(() => Number) @IsInt() @Min(0) @Max(1_000_000) cost!: number;
}

class SettlementsQuery extends PagedDayRangeQuery {
  @ApiPropertyOptional({ enum: ['PENDING', 'SETTLED'] }) @IsOptional() @IsEnum(['PENDING', 'SETTLED']) status?: SettlementStatus;
}

const companyView = (c: DeliveryCompany) => ({
  id: c.id,
  name: c.name,
  contactPerson: c.contactPerson ?? null,
  phone: c.phone ?? null,
  email: c.email ?? null,
  isActive: c.isActive,
  notes: c.notes,
  zoneCosts: c.zoneCosts,
  createdAt: c.createdAt.toISOString(),
});

const SORT = { createdAt: 'createdAt', name: 'name' };

@ApiTags('Admin / Delivery companies')
@ApiBearerAuth()
@UseGuards(AdminAuthGuard)
@Controller('admin/delivery-companies')
export class AdminDeliveryCompaniesController {
  constructor(
    private readonly companies: DeliveryCompanyService,
    private readonly finance: FinanceService,
    private readonly pagination: PaginationService,
  ) {}

  @Get()
  @ApiData(z.array(AdminDeliveryCompany), { meta: PageMeta })
  @ApiOperation({ summary: 'List delivery companies.' })
  async list(@Query() q: CompanyListQuery) {
    const page = this.pagination.resolve(q);
    const sort = parseSort(q.sort, SORT, [{ field: 'name', direction: 1 }]);
    const { items, total } = await this.companies.list({ isActive: q.isActive, search: q.search }, page, sort);
    return paginated(items.map(companyView), this.pagination.meta(page, total));
  }

  @Post()
  @ApiData(AdminDeliveryCompany, { status: 201 })
  @ApiOperation({ summary: 'Create a delivery company.' })
  async create(@Body() dto: CompanyBodyDto) {
    return ok(companyView(await this.companies.create(Object.assign({}, dto, { isActive: dto.isActive ?? true, notes: dto.notes ?? '' }))));
  }

  @Get(':id')
  @ApiData(AdminDeliveryCompanyDetail)
  @ApiOperation({ summary: 'Get a delivery company with its cost per area and its open balance (what it owes the store, what the store owes it for failed attempts, and the net).' })
  async get(@Param() { id }: IdParam) {
    return ok({ ...companyView(await this.companies.get(id)), balance: await this.finance.companyBalance(id) });
  }

  @Patch(':id')
  @ApiData(AdminDeliveryCompany)
  @ApiOperation({ summary: 'Update a delivery company. Inactive companies cannot be assigned to new shipments.' })
  async update(@Param() { id }: IdParam, @Body() dto: CompanyPatchDto) {
    return ok(companyView(await this.companies.update(id, dto)));
  }

  @Delete(':id')
  @ApiData(AdminDeleted)
  @ApiOperation({ summary: 'Delete a delivery company.', description: '409 RESOURCE_IN_USE once it has any delivery attempt; deactivate it instead.' })
  async remove(@Param() { id }: IdParam) {
    await this.companies.delete(id);
    return ok({ deleted: true });
  }

  @Put(':id/zone-costs/:areaId')
  @ApiData(AdminDeliveryCompany)
  @ApiOperation({ summary: 'Set (or replace) the delivery cost for one area.' })
  async setZoneCost(@Param() { id, areaId }: ZoneParams, @Body() dto: ZoneCostDto) {
    return ok(companyView(await this.companies.setZoneCost(id, areaId, dto.cost)));
  }

  @Delete(':id/zone-costs/:areaId')
  @ApiData(AdminDeliveryCompany)
  @ApiOperation({ summary: 'Remove the delivery cost of one area.' })
  async removeZoneCost(@Param() { id, areaId }: ZoneParams) {
    return ok(companyView(await this.companies.removeZoneCost(id, areaId)));
  }

  @Get(':id/settlements')
  @ApiData(z.array(AdminDeliverySettlement), { meta: pageMetaWith({ pending: AdminDeliveryBalance }) })
  @ApiOperation({ summary: 'Delivered shipments and failed-attempt charges of this company with their settlement status and pending balances.' })
  async settlements(@Param() { id }: IdParam, @Query() q: SettlementsQuery) {
    await this.companies.get(id);
    const page = this.pagination.resolve(q);
    const range = resolveOptionalRange(q.from, q.to, this.finance.timeZone);
    const { items, total, pending } = await this.finance.listShipmentSettlements({ companyId: id, status: q.status, ...range }, page);
    const rows = items.map((r) => ({
      ...r,
      deliveredAt: r.deliveredAt?.toISOString() ?? null,
      occurredAt: r.occurredAt.toISOString(),
      receivedAt: r.receivedAt?.toISOString() ?? null,
    }));
    return ok(rows, { meta: { ...this.pagination.meta(page, total), pending } });
  }
}
