import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CustomerAccountController } from './account/customer-account.controller.js';
import { CustomerAddressesController } from './addresses/customer-addresses.controller.js';
import { CustomerAuthController } from './auth/customer-auth.controller.js';

@Module({
  imports: [AuthModule],
  controllers: [CustomerAuthController, CustomerAccountController, CustomerAddressesController],
})
export class CustomerAccountApiModule {}
