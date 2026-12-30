import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CategoriesModule } from '../categories/categories.module.js';
import { MediaModule } from '../media/media.module.js';
import { ProductRepository } from './application/product.repository.js';
import { ProductService } from './application/product.service.js';
import { SupplierDirectory } from './application/supplier-directory.js';
import { ProductChangeNotifier } from './application/product-change-notifier.js';
import { OutboxProductChangeNotifier } from './infrastructure/outbox-product-change-notifier.js';
import { MongoProductRepository } from './infrastructure/mongo-product.repository.js';
import { MongoSupplierDirectory } from './infrastructure/mongo-supplier-directory.js';
import { MongoStockLedger } from './infrastructure/mongo-stock-ledger.js';
import { StockLedger } from './application/stock-ledger.js';
import { StockMovementDoc, StockMovementSchema } from './infrastructure/stock-movement.schema.js';
import { ProductDoc, ProductSchema } from './infrastructure/product.schema.js';

@Module({
  imports: [CategoriesModule, MediaModule, MongooseModule.forFeature([
      { name: ProductDoc.name, schema: ProductSchema },
      { name: StockMovementDoc.name, schema: StockMovementSchema },
    ])],
  providers: [
    ProductService,
    { provide: ProductRepository, useClass: MongoProductRepository },
    { provide: StockLedger, useClass: MongoStockLedger },
    { provide: ProductChangeNotifier, useClass: OutboxProductChangeNotifier },
    { provide: SupplierDirectory, useClass: MongoSupplierDirectory },
  ],
  exports: [ProductService, StockLedger],
})
export class ProductsModule {}
