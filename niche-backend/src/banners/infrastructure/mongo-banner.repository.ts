import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, type Model } from 'mongoose';
import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import { BannerRepository } from '../application/banner.repository.js';
import type { Banner, BannerInput } from '../domain/banner.js';
import { BannerDoc, type BannerDocument } from './banner.schema.js';

const text = (value: { ar: string; en: string } | null | undefined) => (value ? { ar: value.ar, en: value.en } : null);

const toBanner = (doc: BannerDocument): Banner => ({
  id: doc.id as string,
  title: { ar: doc.title.ar, en: doc.title.en },
  subtitle: text(doc.subtitle),
  imageId: doc.imageId,
  ctaLabel: text(doc.ctaLabel),
  ctaLink: doc.ctaLink ?? null,
  sortOrder: doc.sortOrder,
  isActive: doc.isActive,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
});

@Injectable()
export class MongoBannerRepository extends BannerRepository {
  constructor(@InjectModel(BannerDoc.name) private readonly model: Model<BannerDoc>) {
    super();
  }

  async list(filter: { isActive?: boolean }, page: PageRequest, sort: SortSpec[]) {
    const query = filter.isActive === undefined ? {} : { isActive: filter.isActive };
    const sortSpec = Object.fromEntries([...sort.map((s) => [s.field, s.direction] as const), ['_id', 1] as const]);
    const [docs, total] = await Promise.all([this.model.find(query).sort(sortSpec).skip(page.skip).limit(page.limit), this.model.countDocuments(query)]);
    return { items: docs.map(toBanner), total };
  }

  async find(id: string) {
    if (!isValidObjectId(id)) return null;
    const doc = await this.model.findById(id);
    return doc ? toBanner(doc) : null;
  }

  async create(input: BannerInput) {
    return toBanner(await this.model.create(input));
  }

  async update(id: string, patch: Partial<BannerInput>) {
    if (!isValidObjectId(id)) return null;
    const doc = await this.model.findByIdAndUpdate(id, { $set: patch }, { returnDocument: 'after' });
    return doc ? toBanner(doc) : null;
  }

  async delete(id: string) {
    return isValidObjectId(id) && (await this.model.deleteOne({ _id: id })).deletedCount === 1;
  }
}
