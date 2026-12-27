import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ProductsModule } from '../products/products.module.js';
import { WishlistRepository } from './application/wishlist.repository.js';
import { WishlistService } from './application/wishlist.service.js';
import { MongoWishlistRepository } from './infrastructure/mongo-wishlist.repository.js';
import { WishlistItemDoc, WishlistItemSchema } from './infrastructure/wishlist.schema.js';

@Module({
  imports: [ProductsModule, MongooseModule.forFeature([{ name: WishlistItemDoc.name, schema: WishlistItemSchema }])],
  providers: [WishlistService, { provide: WishlistRepository, useClass: MongoWishlistRepository }],
  exports: [WishlistService],
})
export class WishlistModule {}
