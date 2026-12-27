import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { OrdersModule } from '../orders/orders.module.js';
import { ProductsModule } from '../products/products.module.js';
import { ReviewRepository } from './application/review.repository.js';
import { ReviewService } from './application/review.service.js';
import { MongoReviewRepository } from './infrastructure/mongo-review.repository.js';
import { ReviewDoc, ReviewSchema } from './infrastructure/review.schema.js';

@Module({
  imports: [ProductsModule, OrdersModule, MongooseModule.forFeature([{ name: ReviewDoc.name, schema: ReviewSchema }])],
  providers: [ReviewService, { provide: ReviewRepository, useClass: MongoReviewRepository }],
  exports: [ReviewService],
})
export class ReviewsModule {}
