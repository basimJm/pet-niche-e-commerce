import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Types, type Model } from 'mongoose';
import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import { escapeRegex } from '../../shared/infrastructure/mongo/escape-regex.js';
import { DeliveryCompanyRepository, type DeliveryCompanyFilter } from '../application/delivery-company.repository.js';
import type { DeliveryCompany, DeliveryCompanyInput } from '../domain/delivery-company.js';
import { DeliveryCompanyDoc, type DeliveryCompanyDocument } from './delivery-company.schema.js';

const toCompany = (doc: DeliveryCompanyDocument): DeliveryCompany => ({
  id: doc.id as string,
  name: doc.name,
  contactPerson: doc.contactPerson,
  phone: doc.phone,
  email: doc.email,
  isActive: doc.isActive,
  notes: doc.notes,
  zoneCosts: doc.zoneCosts.map((z) => ({ areaId: z.areaId.toString(), cost: z.cost })),
  createdAt: doc.createdAt,
});

@Injectable()
export class MongoDeliveryCompanyRepository extends DeliveryCompanyRepository {
  constructor(@InjectModel(DeliveryCompanyDoc.name) private readonly model: Model<DeliveryCompanyDoc>) {
    super();
  }

  async list(filter: DeliveryCompanyFilter, page: PageRequest, sort: SortSpec[]) {
    const query: Record<string, unknown> = {};
    if (filter.isActive !== undefined) query.isActive = filter.isActive;
    if (filter.search) {
      const rx = new RegExp(escapeRegex(filter.search), 'i');
      query.$or = [{ name: rx }, { contactPerson: rx }, { phone: rx }];
    }
    const sortSpec = Object.fromEntries([...sort.map((s) => [s.field, s.direction] as const), ['_id', 1] as const]);
    const [docs, total] = await Promise.all([
      this.model.find(query).sort(sortSpec).skip(page.skip).limit(page.limit),
      this.model.countDocuments(query),
    ]);
    return { items: docs.map(toCompany), total };
  }

  async find(id: string) {
    if (!isValidObjectId(id)) return null;
    const doc = await this.model.findById(id);
    return doc ? toCompany(doc) : null;
  }

  async create(input: DeliveryCompanyInput) {
    return toCompany(await this.model.create(input));
  }

  async update(id: string, patch: Partial<DeliveryCompanyInput>) {
    if (!isValidObjectId(id)) return null;
    const doc = await this.model.findByIdAndUpdate(id, { $set: patch }, { returnDocument: 'after' });
    return doc ? toCompany(doc) : null;
  }

  async delete(id: string) {
    return (await this.model.deleteOne({ _id: id })).deletedCount === 1;
  }

  async setZoneCost(id: string, areaId: string, cost: number) {
    if (!isValidObjectId(id)) return null;
    const area = new Types.ObjectId(areaId);
    // Update in place when the area exists, otherwise append; both are single conditional writes.
    const updated = await this.model.findOneAndUpdate(
      { _id: id, 'zoneCosts.areaId': area },
      { $set: { 'zoneCosts.$.cost': cost } },
      { returnDocument: 'after' },
    );
    if (updated) return toCompany(updated);
    const pushed = await this.model.findOneAndUpdate(
      { _id: id, 'zoneCosts.areaId': { $ne: area } },
      { $push: { zoneCosts: { areaId: area, cost } } },
      { returnDocument: 'after' },
    );
    if (pushed) return toCompany(pushed);
    // A concurrent writer added the same area between the two writes; its row is the current one.
    return this.find(id);
  }

  async removeZoneCost(id: string, areaId: string) {
    if (!isValidObjectId(id) || !isValidObjectId(areaId)) return null;
    const doc = await this.model.findByIdAndUpdate(id, { $pull: { zoneCosts: { areaId: new Types.ObjectId(areaId) } } }, { returnDocument: 'after' });
    return doc ? toCompany(doc) : null;
  }
}
