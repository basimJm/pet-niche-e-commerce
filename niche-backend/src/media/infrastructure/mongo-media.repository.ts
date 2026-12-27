import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, type Model } from 'mongoose';
import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import type { Media, MediaOwner } from '../domain/media.js';
import { MediaRepository, type MediaFilter } from '../application/ports.js';
import { MediaDoc, type MediaDocument } from './media.schema.js';

const toDomain = (doc: MediaDocument): Media => ({
  id: doc.id as string,
  kind: doc.kind,
  mimeType: doc.mimeType,
  sizeBytes: doc.sizeBytes,
  width: doc.width ?? undefined,
  height: doc.height ?? undefined,
  files: doc.files,
  owner: doc.owner ? { type: doc.owner.type, id: doc.owner.id } : undefined,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
});

const validIds = (ids: string[]) => ids.filter((id) => isValidObjectId(id));

@Injectable()
export class MongoMediaRepository extends MediaRepository {
  constructor(@InjectModel(MediaDoc.name) private readonly model: Model<MediaDoc>) {
    super();
  }

  async create(data: Omit<Media, 'id' | 'createdAt' | 'updatedAt'>) {
    return toDomain(await this.model.create({ ...data, owner: data.owner ?? null }));
  }

  async findById(id: string) {
    if (!isValidObjectId(id)) return null;
    const doc = await this.model.findById(id);
    return doc ? toDomain(doc) : null;
  }

  async findMany(ids: string[]) {
    const valid = validIds(ids);
    if (!valid.length) return [];
    return (await this.model.find({ _id: { $in: valid } })).map(toDomain);
  }

  async replaceFiles(
    id: string,
    data: { mimeType: string; sizeBytes: number; width?: number; height?: number; files: Record<string, { key: string; bytes: number }> },
  ) {
    if (!isValidObjectId(id)) return null;
    const doc = await this.model.findByIdAndUpdate(id, { $set: data }, { returnDocument: 'after' });
    return doc ? toDomain(doc) : null;
  }

  async delete(id: string) {
    return (await this.model.deleteOne({ _id: id })).deletedCount === 1;
  }

  async deleteIfUnowned(id: string) {
    return (await this.model.deleteOne({ _id: id, owner: null })).deletedCount === 1;
  }

  async list(filter: MediaFilter, page: PageRequest, sort: SortSpec[]) {
    const query = {
      ...(filter.kind ? { kind: filter.kind } : {}),
      ...(filter.attached === undefined ? {} : { owner: filter.attached ? { $ne: null } : null }),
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

  async claim(ids: string[], owner: MediaOwner) {
    const valid = validIds(ids);
    const result = await this.model.updateMany(
      {
        _id: { $in: valid },
        $or: [{ owner: null }, { 'owner.type': owner.type, 'owner.id': owner.id }],
      },
      { $set: { owner: { type: owner.type, id: owner.id }, unownedSince: null } },
    );
    return result.matchedCount;
  }

  async release(ids: string[], owner: MediaOwner) {
    await this.model.updateMany(
      { _id: { $in: validIds(ids) }, 'owner.type': owner.type, 'owner.id': owner.id },
      { $set: { owner: null, unownedSince: new Date() } },
    );
  }

  async findOrphans(olderThan: Date, limit: number) {
    const docs = await this.model.find({ owner: null, unownedSince: { $lt: olderThan } }).limit(limit);
    return docs.map(toDomain);
  }
}
