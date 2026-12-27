import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { LocationsModule } from '../locations/locations.module.js';
import { OrdersModule } from '../orders/orders.module.js';
import { DeliveryCompanyRepository } from './application/delivery-company.repository.js';
import { DeliveryCompanyService } from './application/delivery-company.service.js';
import { DeliveryCompanyDoc, DeliveryCompanySchema } from './infrastructure/delivery-company.schema.js';
import { MongoDeliveryCompanyRepository } from './infrastructure/mongo-delivery-company.repository.js';

@Module({
  imports: [OrdersModule, LocationsModule, MongooseModule.forFeature([{ name: DeliveryCompanyDoc.name, schema: DeliveryCompanySchema }])],
  providers: [DeliveryCompanyService, { provide: DeliveryCompanyRepository, useClass: MongoDeliveryCompanyRepository }],
  exports: [DeliveryCompanyService],
})
export class DeliveryCompaniesModule {}
