import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ProductsModule } from '../products/products.module.js';
import { CartRepository } from './application/cart.repository.js';
import { CartService } from './application/cart.service.js';
import { CartDoc, CartSchema } from './infrastructure/cart.schema.js';
import { MongoCartRepository } from './infrastructure/mongo-cart.repository.js';

@Module({
  imports: [ProductsModule, MongooseModule.forFeature([{ name: CartDoc.name, schema: CartSchema }])],
  providers: [CartService, { provide: CartRepository, useClass: MongoCartRepository }],
  exports: [CartService],
})
export class CartModule {}
