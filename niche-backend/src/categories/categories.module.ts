import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MediaModule } from '../media/media.module.js';
import { CategoryRepository } from './application/category.repository.js';
import { CategoryService } from './application/category.service.js';
import { CategoryDoc, CategorySchema } from './infrastructure/category.schema.js';
import { MongoCategoryRepository } from './infrastructure/mongo-category.repository.js';

@Module({
  imports: [MediaModule, MongooseModule.forFeature([{ name: CategoryDoc.name, schema: CategorySchema }])],
  providers: [CategoryService, { provide: CategoryRepository, useClass: MongoCategoryRepository }],
  exports: [CategoryService],
})
export class CategoriesModule {}
