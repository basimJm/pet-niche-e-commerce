import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags, PartialType } from '@nestjs/swagger';
import { IsMongoId } from 'class-validator';
import { AddressService } from '../../addresses/application/address.service.js';
import { CurrentCustomer, CustomerAuthGuard } from '../../auth/guards.js';
import type { Customer } from '../../customers/domain/customer.js';
import { ok } from '../../shared/presentation/http/api-result.js';
import { SaveAddressDto } from '../auth/customer-auth.dto.js';
import { addressView } from '../views.js';
import { ApiData } from '../../shared/swagger/api-data.js';
import { CustomerAddress, CustomerAddressDeleted } from './customer-addresses.schemas.js';
import { z } from 'zod';

class UpdateAddressDto extends PartialType(SaveAddressDto) {}

class IdParam {
  @ApiPropertyOptional() @IsMongoId() id!: string;
}

@ApiTags('Customer / Addresses')
@ApiBearerAuth()
@UseGuards(CustomerAuthGuard)
@Controller('customer/addresses')
export class CustomerAddressesController {
  constructor(private readonly addresses: AddressService) {}

  @Get()
  @ApiData(z.array(CustomerAddress))
  @ApiOperation({ summary: 'List my saved addresses (default first).' })
  async list(@CurrentCustomer() customer: Customer) {
    return ok((await this.addresses.list(customer.id)).map(addressView));
  }

  @Get(':id')
  @ApiData(CustomerAddress)
  @ApiOperation({ summary: 'Get one of my addresses.' })
  async get(@CurrentCustomer() customer: Customer, @Param() { id }: IdParam) {
    return ok(addressView(await this.addresses.get(customer.id, id)));
  }

  @Post()
  @ApiData(CustomerAddress, { status: 201 })
  @ApiOperation({ summary: 'Add an address.' })
  async create(@CurrentCustomer() customer: Customer, @Body() dto: SaveAddressDto) {
    const { isDefault, ...fields } = dto;
    const created = await this.addresses.create(
      customer.id,
      {
        ...fields,
        recipientName: fields.recipientName ?? `${customer.firstName} ${customer.lastName}`,
        phone: fields.phone ?? customer.phone,
      },
      isDefault ?? false,
    );
    return ok(addressView(created));
  }

  @Patch(':id')
  @ApiData(CustomerAddress)
  @ApiOperation({ summary: 'Update one of my addresses.' })
  async update(@CurrentCustomer() customer: Customer, @Param() { id }: IdParam, @Body() dto: UpdateAddressDto) {
    const { isDefault, ...fields } = dto;
    let updated = await this.addresses.update(customer.id, id, fields);
    if (isDefault) updated = await this.addresses.setDefault(customer.id, id);
    return ok(addressView(updated));
  }

  @Post(':id/default')
  @HttpCode(200)
  @ApiData(CustomerAddress)
  @ApiOperation({ summary: 'Make this my default address.' })
  async makeDefault(@CurrentCustomer() customer: Customer, @Param() { id }: IdParam) {
    return ok(addressView(await this.addresses.setDefault(customer.id, id)));
  }

  @Delete(':id')
  @ApiData(CustomerAddressDeleted)
  @ApiOperation({ summary: 'Delete an address. If it was the default, the newest one becomes default.' })
  async remove(@CurrentCustomer() customer: Customer, @Param() { id }: IdParam) {
    await this.addresses.remove(customer.id, id);
    return ok({ deleted: true });
  }
}
