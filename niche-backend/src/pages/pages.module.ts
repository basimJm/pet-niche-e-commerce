import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PageRepository } from './application/page.repository.js';
import { PageService } from './application/page.service.js';
import { MongoPageRepository } from './infrastructure/mongo-page.repository.js';
import { PageDoc, PageSchema } from './infrastructure/page.schema.js';

@Module({
  imports: [MongooseModule.forFeature([{ name: PageDoc.name, schema: PageSchema }])],
  providers: [PageService, { provide: PageRepository, useClass: MongoPageRepository }],
  exports: [PageService],
})
export class PagesModule {}
