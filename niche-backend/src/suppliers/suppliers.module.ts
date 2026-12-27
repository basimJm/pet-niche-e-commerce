import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { OrdersModule } from '../orders/orders.module.js';
import { SupplierRepository } from './application/supplier.repository.js';
import { SupplierService } from './application/supplier.service.js';
import { MongoSupplierRepository } from './infrastructure/mongo-supplier.repository.js';
import { SupplierDoc, SupplierSchema } from './infrastructure/supplier.schema.js';

@Module({
  imports: [OrdersModule, MongooseModule.forFeature([{ name: SupplierDoc.name, schema: SupplierSchema }])],
  providers: [SupplierService, { provide: SupplierRepository, useClass: MongoSupplierRepository }],
  exports: [SupplierService],
})
export class SuppliersModule {}
