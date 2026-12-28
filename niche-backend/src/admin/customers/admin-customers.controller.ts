import { z } from 'zod';
import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsEnum, IsMongoId, IsOptional, IsString, MaxLength } from 'class-validator';
import { AdminAuthGuard } from '../../auth/guards.js';
import { CustomerAdminService } from '../../customers/application/customer-admin.service.js';
import type { Customer } from '../../customers/domain/customer.js';
import { AddressService } from '../../addresses/application/address.service.js';
import { PaginationService } from '../../shared/application/pagination.service.js';
import { parseSort } from '../../shared/application/pagination.js';
import { ok, paginated } from '../../shared/presentation/http/api-result.js';
import { PaginationQueryDto } from '../../shared/presentation/http/pagination-query.dto.js';
import { addressView } from '../../customer/views.js';
import { ApiData } from '../../shared/swagger/api-data.js';
import { PageMeta } from '../../shared/swagger/common-schemas.js';
import { AdminCustomer, AdminCustomerDetail } from './admin-customers.schemas.js';

const SORT_FIELDS = { createdAt: 'createdAt', firstName: 'firstName', lastName: 'lastName', lastLoginAt: 'lastLoginAt' };

class CustomerListQuery extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['active', 'blocked'] }) @IsOptional() @IsEnum(['active', 'blocked']) status?: 'active' | 'blocked';
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) tag?: string;
  @ApiPropertyOptional({ description: 'Name or phone.' }) @IsOptional() @IsString() @MaxLength(100) search?: string;
}

class IdParam {
  @ApiProperty() @IsMongoId() id!: string;
}

class BlockDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

class NotesDto {
  @ApiProperty() @IsString() @MaxLength(2000) notes!: string;
}

class TagsDto {
  @ApiProperty({ type: [String] }) @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(30, { each: true }) tags!: string[];
}

const adminCustomerView = (customer: Customer) => ({
  id: customer.id,
  phone: customer.phone,
  firstName: customer.firstName,
  lastName: customer.lastName,
  status: customer.status,
  blockedAt: customer.blockedAt ?? null,
  blockReason: customer.blockReason ?? null,
  notes: customer.notes,
  tags: customer.tags,
  lastLoginAt: customer.lastLoginAt ?? null,
  createdAt: customer.createdAt,
});

@ApiTags('Admin / Customers')
@ApiBearerAuth()
@UseGuards(AdminAuthGuard)
@Controller('admin/customers')
export class AdminCustomersController {
  constructor(
    private readonly customers: CustomerAdminService,
    private readonly addresses: AddressService,
    private readonly pagination: PaginationService,
  ) {}

  @Get()
  @ApiData(z.array(AdminCustomer), { meta: PageMeta })
  @ApiOperation({ summary: 'List customers with search, filters and sorting.' })
  async list(@Query() query: CustomerListQuery) {
    const page = this.pagination.resolve(query);
    const sort = parseSort(query.sort, SORT_FIELDS, [{ field: 'createdAt', direction: -1 }]);
    const { items, total } = await this.customers.list(
      { status: query.status, tag: query.tag, search: query.search },
      page,
      sort,
    );
    return paginated(items.map(adminCustomerView), this.pagination.meta(page, total));
  }

  @Get('tags')
  @ApiData(z.array(z.string()))
  @ApiOperation({ summary: 'Distinct customer tags in use, sorted A to Z, at most 200. For the tag filter of the customer list.' })
  async tagList() {
    return ok(await this.customers.distinctTags());
  }

  @Get(':id')
  @ApiData(AdminCustomerDetail)
  @ApiOperation({ summary: 'Customer detail with saved addresses.' })
  async get(@Param() { id }: IdParam) {
    const customer = await this.customers.get(id);
    const addresses = await this.addresses.list(id);
    return ok({ ...adminCustomerView(customer), addresses: addresses.map(addressView) });
  }

  @Post(':id/block')
  @ApiData(AdminCustomer, { status: 201 })
  @ApiOperation({ summary: 'Block the customer and end all their sessions immediately.' })
  async block(@Param() { id }: IdParam, @Body() dto: BlockDto) {
    return ok(adminCustomerView(await this.customers.setBlocked(id, true, dto.reason)));
  }

  @Post(':id/unblock')
  @ApiData(AdminCustomer, { status: 201 })
  @ApiOperation({ summary: 'Unblock the customer.' })
  async unblock(@Param() { id }: IdParam) {
    return ok(adminCustomerView(await this.customers.setBlocked(id, false)));
  }

  @Patch(':id/notes')
  @ApiData(AdminCustomer)
  @ApiOperation({ summary: 'Set internal notes (never shown to the customer).' })
  async notes(@Param() { id }: IdParam, @Body() dto: NotesDto) {
    return ok(adminCustomerView(await this.customers.setNotes(id, dto.notes)));
  }

  @Patch(':id/tags')
  @ApiData(AdminCustomer)
  @ApiOperation({ summary: 'Replace internal tags (never shown to the customer).' })
  async tags(@Param() { id }: IdParam, @Body() dto: TagsDto) {
    return ok(adminCustomerView(await this.customers.setTags(id, dto.tags)));
  }
}
