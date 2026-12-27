import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { OrdersModule } from '../orders/orders.module.js';
import { FinanceLedger, ProductCategoryLookup } from './application/finance.repository.js';
import { FinanceService } from './application/finance.service.js';
import { SupplierReportService } from './application/supplier-report.service.js';
import { DeliverySettlementDoc, DeliverySettlementSchema, SupplierPaymentDoc, SupplierPaymentSchema } from './infrastructure/finance.schema.js';
import { MongoFinanceLedger, MongoProductCategoryLookup } from './infrastructure/mongo-finance.ledger.js';

@Module({
  imports: [
    OrdersModule,
    MongooseModule.forFeature([
      { name: SupplierPaymentDoc.name, schema: SupplierPaymentSchema },
      { name: DeliverySettlementDoc.name, schema: DeliverySettlementSchema },
    ]),
  ],
  providers: [
    FinanceService,
    SupplierReportService,
    { provide: FinanceLedger, useClass: MongoFinanceLedger },
    { provide: ProductCategoryLookup, useClass: MongoProductCategoryLookup },
  ],
  exports: [FinanceService, SupplierReportService, ProductCategoryLookup],
})
export class FinanceModule {}
