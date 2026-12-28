import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsEnum, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { AdminAuthGuard } from '../../auth/guards.js';
import { FinanceService, type SettlementStatus } from '../../finance/application/finance.service.js';
import { SupplierReportService } from '../../finance/application/supplier-report.service.js';
import { parseSort } from '../../shared/application/pagination.js';
import { PaginationService } from '../../shared/application/pagination.service.js';
import { ok, paginated } from '../../shared/presentation/http/api-result.js';
import { QueryBoolean } from '../../shared/presentation/http/query-boolean.js';
import { PaginationQueryDto } from '../../shared/presentation/http/pagination-query.dto.js';
import { SupplierService } from '../../suppliers/application/supplier.service.js';
import type { Supplier } from '../../suppliers/domain/supplier.js';
import { IdParam } from '../catalog/catalog.dto.js';
import { PagedDayRangeQuery, resolveOptionalRange } from '../finance/report-range.js';
import { z } from 'zod';
import { ApiData } from '../../shared/swagger/api-data.js';
import { PageMeta, pageMetaWith } from '../../shared/swagger/common-schemas.js';
import { AdminDeleted } from '../catalog/admin-views.schemas.js';
import {
  AdminSupplier,
  AdminSupplierDetail,
  AdminSupplierPayable,
  AdminSupplierPayablesPending,
  AdminSupplierProduct,
} from './admin-suppliers.schemas.js';

const PHONE = /^\+?[0-9]{7,15}$/;

class SupplierBodyDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(200) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) company?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) contactPerson?: string;
  @ApiPropertyOptional({ example: '+962791234567' }) @IsOptional() @Matches(PHONE) phone?: string;
  @ApiPropertyOptional({ example: '+962791234567', description: 'Digits for a WhatsApp chat; the admin app builds the link.' }) @IsOptional() @Matches(PHONE) whatsapp?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) address?: string;
  @ApiPropertyOptional({ default: true }) @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional({ description: 'Private notes.' }) @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

class SupplierPatchDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(1) @MaxLength(200) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) company?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) contactPerson?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(PHONE) phone?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(PHONE) whatsapp?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) address?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

class SupplierListQuery extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @QueryBoolean() isActive?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) search?: string;
}

class PaymentsQuery extends PagedDayRangeQuery {
  @ApiPropertyOptional({ enum: ['PENDING', 'SETTLED'] }) @IsOptional() @IsEnum(['PENDING', 'SETTLED']) status?: SettlementStatus;
}

const supplierView = (s: Supplier) => ({
  id: s.id,
  name: s.name,
  company: s.company ?? null,
  contactPerson: s.contactPerson ?? null,
  phone: s.phone ?? null,
  whatsapp: s.whatsapp ?? null,
  email: s.email ?? null,
  address: s.address ?? null,
  isActive: s.isActive,
  notes: s.notes,
  createdAt: s.createdAt.toISOString(),
});

const SORT = { createdAt: 'createdAt', name: 'name' };

@ApiTags('Admin / Suppliers')
@ApiBearerAuth()
@UseGuards(AdminAuthGuard)
@Controller('admin/suppliers')
export class AdminSuppliersController {
  constructor(
    private readonly suppliers: SupplierService,
    private readonly reports: SupplierReportService,
    private readonly finance: FinanceService,
    private readonly pagination: PaginationService,
  ) {}

  @Get()
  @ApiData(z.array(AdminSupplier), { meta: PageMeta })
  @ApiOperation({ summary: 'List suppliers.' })
  async list(@Query() q: SupplierListQuery) {
    const page = this.pagination.resolve(q);
    const sort = parseSort(q.sort, SORT, [{ field: 'name', direction: 1 }]);
    const { items, total } = await this.suppliers.list({ isActive: q.isActive, search: q.search }, page, sort);
    return paginated(items.map(supplierView), this.pagination.meta(page, total));
  }

  @Post()
  @ApiData(AdminSupplier, { status: 201 })
  @ApiOperation({ summary: 'Create a supplier.' })
  async create(@Body() dto: SupplierBodyDto) {
    return ok(supplierView(await this.suppliers.create(Object.assign({}, dto, { isActive: dto.isActive ?? true, notes: dto.notes ?? '' }))));
  }

  @Get(':id')
  @ApiData(AdminSupplierDetail)
  @ApiOperation({ summary: 'Supplier details with product counts and the financial/performance summary.' })
  async get(@Param() { id }: IdParam) {
    const supplier = await this.suppliers.get(id);
    const [products, summary] = await Promise.all([this.suppliers.productCounts(id), this.reports.summary(id)]);
    return ok({ ...supplierView(supplier), products, ...summary });
  }

  @Patch(':id')
  @ApiData(AdminSupplier)
  @ApiOperation({ summary: 'Update a supplier. Set isActive=false to stop assigning it to new products.' })
  async update(@Param() { id }: IdParam, @Body() dto: SupplierPatchDto) {
    return ok(supplierView(await this.suppliers.update(id, dto)));
  }

  @Delete(':id')
  @ApiData(AdminDeleted)
  @ApiOperation({ summary: 'Delete a supplier.', description: '409 RESOURCE_IN_USE while it has products or orders; deactivate it instead.' })
  async remove(@Param() { id }: IdParam) {
    await this.suppliers.delete(id);
    return ok({ deleted: true });
  }

  @Get(':id/products')
  @ApiData(z.array(AdminSupplierProduct), { meta: PageMeta })
  @ApiOperation({ summary: 'Products of this supplier with price, cost and stock.' })
  async products(@Param() { id }: IdParam, @Query() q: PaginationQueryDto) {
    await this.suppliers.get(id);
    const page = this.pagination.resolve(q);
    const { items, total } = await this.suppliers.listProducts(id, page);
    return paginated(items, this.pagination.meta(page, total));
  }

  @Get(':id/payments')
  @ApiData(z.array(AdminSupplierPayable), { meta: pageMetaWith({ pending: AdminSupplierPayablesPending }) })
  @ApiOperation({ summary: 'Payment history and outstanding balance per order. Order history: GET /admin/orders?supplierId=.' })
  async payments(@Param() { id }: IdParam, @Query() q: PaymentsQuery) {
    await this.suppliers.get(id);
    const page = this.pagination.resolve(q);
    const range = resolveOptionalRange(q.from, q.to, this.finance.timeZone);
    const direction = parseSort(q.sort, { deliveredAt: 'deliveredAt' }, [{ field: 'deliveredAt', direction: -1 }])[0]?.direction;
    const { items, total, pending } = await this.finance.listSupplierPayables({ supplierId: id, status: q.status, ...range }, page, direction);
    const rows = items.map((r) => ({ ...r, deliveredAt: r.deliveredAt.toISOString(), paidAt: r.paidAt?.toISOString() ?? null }));
    return ok(rows, { meta: { ...this.pagination.meta(page, total), pending } });
  }
}
