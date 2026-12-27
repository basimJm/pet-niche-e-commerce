import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Types, type Connection, type Model } from 'mongoose';
import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import { AppError } from '../../shared/domain/app-error.js';
import { escapeRegex } from '../../shared/infrastructure/mongo/escape-regex.js';
import { CategoryRepository, type CategoryFilter, type CategoryInput } from '../application/category.repository.js';
import type { Category } from '../domain/category.js';
import { CategoryDoc, type CategoryDocument } from './category.schema.js';

const toDomain = (doc: CategoryDocument): Category => ({
  id: doc.id as string,
  name: { ar: doc.name.ar, en: doc.name.en },
  description: { ar: doc.description.ar, en: doc.description.en },
  slug: doc.slug,
  imageId: doc.imageId ?? undefined,
  sortOrder: doc.sortOrder,
  isActive: doc.isActive,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
});

const isDuplicate = (error: unknown) => (error as { code?: number }).code === 11000;

@Injectable()
export class MongoCategoryRepository extends CategoryRepository {
  constructor(
    @InjectModel(CategoryDoc.name) private readonly model: Model<CategoryDoc>,
    @InjectConnection() private readonly connection: Connection,
  ) {
    super();
  }

  async list(filter: CategoryFilter, page: PageRequest, sort: SortSpec[]) {
    const rx = filter.search ? new RegExp(escapeRegex(filter.search), 'i') : null;
    const query = {
      ...(filter.isActive === undefined ? {} : { isActive: filter.isActive }),
      ...(rx ? { $or: [{ 'name.ar': rx }, { 'name.en': rx }, { slug: rx }] } : {}),
    };
    const [docs, total] = await Promise.all([
      this.model
        .find(query)
        .sort(Object.fromEntries(sort.map((s) => [s.field, s.direction])))
        .skip(page.skip)
        .limit(page.limit),
      this.model.countDocuments(query),
    ]);
    return { items: docs.map(toDomain), total };
  }

  async findById(id: string) {
    if (!isValidObjectId(id)) return null;
    const doc = await this.model.findById(id);
    return doc ? toDomain(doc) : null;
  }

  async findBySlug(slug: string) {
    const doc = await this.model.findOne({ slug });
    return doc ? toDomain(doc) : null;
  }

  async create(input: CategoryInput) {
    try {
      return toDomain(await this.model.create(input));
    } catch (error) {
      if (isDuplicate(error)) throw new AppError('SLUG_ALREADY_EXISTS', { cause: error });
      throw error;
    }
  }

  async update(id: string, patch: Partial<CategoryInput>) {
    if (!isValidObjectId(id)) return null;
    try {
      const doc = await this.model.findByIdAndUpdate(id, { $set: patch }, { returnDocument: 'after' });
      return doc ? toDomain(doc) : null;
    } catch (error) {
      if (isDuplicate(error)) throw new AppError('SLUG_ALREADY_EXISTS', { cause: error });
      throw error;
    }
  }

  async delete(id: string) {
    return (await this.model.deleteOne({ _id: id })).deletedCount === 1;
  }

  countProducts(categoryId: string) {
    return this.connection.collection('products').countDocuments({ categoryId: new Types.ObjectId(categoryId) });
  }
}
