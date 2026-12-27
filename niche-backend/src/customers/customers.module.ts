import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AddressesModule } from '../addresses/addresses.module.js';
import { OtpModule } from '../otp/otp.module.js';
import { SessionsModule } from '../sessions/sessions.module.js';
import { CustomerAdminService } from './application/customer-admin.service.js';
import { CustomerAuthService } from './application/customer-auth.service.js';
import { CustomerProfileService } from './application/customer-profile.service.js';
import { CustomerRepository } from './application/customer.repository.js';
import { CustomerDoc, CustomerSchema } from './infrastructure/customer.schema.js';
import { MongoCustomerRepository } from './infrastructure/mongo-customer.repository.js';

@Module({
  imports: [
    SessionsModule,
    OtpModule,
    AddressesModule,
    MongooseModule.forFeature([{ name: CustomerDoc.name, schema: CustomerSchema }]),
  ],
  providers: [
    CustomerAuthService,
    CustomerProfileService,
    CustomerAdminService,
    { provide: CustomerRepository, useClass: MongoCustomerRepository },
  ],
  exports: [CustomerAuthService, CustomerProfileService, CustomerAdminService, AddressesModule],
})
export class CustomersModule {}
