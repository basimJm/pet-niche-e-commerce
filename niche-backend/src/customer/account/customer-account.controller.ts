import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrentCustomer, CustomerAuthGuard } from '../../auth/guards.js';
import { CustomerProfileService } from '../../customers/application/customer-profile.service.js';
import type { Customer } from '../../customers/domain/customer.js';
import { ok } from '../../shared/presentation/http/api-result.js';
import { customerView } from '../views.js';
import { ApiData } from '../../shared/swagger/api-data.js';
import { CustomerProfile } from './customer-account.schemas.js';

export class UpdateProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(50) firstName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(50) lastName?: string;
}

@ApiTags('Customer / Account')
@ApiBearerAuth()
@UseGuards(CustomerAuthGuard)
@Controller('customer/me')
export class CustomerAccountController {
  constructor(private readonly profile: CustomerProfileService) {}

  @Get()
  @ApiData(CustomerProfile)
  @ApiOperation({ summary: 'The signed-in customer profile.' })
  me(@CurrentCustomer() customer: Customer) {
    return ok(customerView(customer));
  }

  @Patch()
  @ApiData(CustomerProfile)
  @ApiOperation({ summary: 'Update first and last name. The phone number cannot be changed.' })
  async update(@CurrentCustomer() customer: Customer, @Body() dto: UpdateProfileDto) {
    return ok(customerView(await this.profile.update(customer.id, dto)));
  }
}
