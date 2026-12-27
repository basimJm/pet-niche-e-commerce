import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { PageRepository } from '../application/page.repository.js';
import type { Page, PageInput, PageSlug } from '../domain/page.js';
import { PageDoc, type PageDocument } from './page.schema.js';

const toPage = (doc: PageDocument): Page => ({
  slug: doc.slug as PageSlug,
  title: { ar: doc.title.ar, en: doc.title.en },
  content: { ar: doc.content.ar, en: doc.content.en },
  isPublished: doc.isPublished,
  exists: true,
  updatedAt: doc.updatedAt,
});

@Injectable()
export class MongoPageRepository extends PageRepository {
  constructor(@InjectModel(PageDoc.name) private readonly model: Model<PageDoc>) {
    super();
  }

  async all() {
    return (await this.model.find()).map(toPage);
  }

  async find(slug: PageSlug) {
    const doc = await this.model.findOne({ slug });
    return doc ? toPage(doc) : null;
  }

  async upsert(slug: PageSlug, input: PageInput) {
    const doc = await this.model.findOneAndUpdate({ slug }, { $set: input, $setOnInsert: { slug } }, { upsert: true, returnDocument: 'after' });
    return toPage(doc);
  }
}
