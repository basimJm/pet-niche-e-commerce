import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, type Model } from 'mongoose';
import { currentSession } from '../../shared/infrastructure/mongo/mongo-unit-of-work.js';
import { AddressRepository } from '../application/address.repository.js';
import type { Address, NewAddress } from '../domain/address.js';
import { AddressDoc, type AddressDocument } from './address.schema.js';

const toDomain = (doc: AddressDocument): Address => ({
  id: doc.id as string,
  customerId: doc.customerId.toString(),
  label: doc.label ?? undefined,
  recipientName: doc.recipientName,
  phone: doc.phone,
  countryCode: doc.countryCode,
  cityId: doc.cityId.toString(),
  areaId: doc.areaId.toString(),
  street: doc.street,
  building: doc.building ?? undefined,
  apartment: doc.apartment ?? undefined,
  deliveryNotes: doc.deliveryNotes ?? undefined,
  isDefault: doc.isDefault,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
});

@Injectable()
export class MongoAddressRepository extends AddressRepository {
  constructor(@InjectModel(AddressDoc.name) private readonly model: Model<AddressDoc>) {
    super();
  }

  async list(customerId: string) {
    const docs = await this.model
      .find({ customerId })
      .sort({ isDefault: -1, createdAt: -1 })
      .session(currentSession() ?? null);
    return docs.map(toDomain);
  }

  count(customerId: string) {
    return this.model.countDocuments({ customerId }).session(currentSession() ?? null);
  }

  async find(customerId: string, id: string) {
    if (!isValidObjectId(id)) return null;
    const doc = await this.model.findOne({ _id: id, customerId }).session(currentSession() ?? null);
    return doc ? toDomain(doc) : null;
  }

  async findNewest(customerId: string) {
    const doc = await this.model
      .findOne({ customerId })
      .sort({ createdAt: -1 })
      .session(currentSession() ?? null);
    return doc ? toDomain(doc) : null;
  }

  async create(customerId: string, data: NewAddress, isDefault: boolean) {
    const [doc] = await this.model.create([{ ...data, customerId, isDefault }], {
      session: currentSession(),
    });
    return toDomain(doc as AddressDocument);
  }

  async update(customerId: string, id: string, data: Partial<NewAddress>) {
    if (!isValidObjectId(id)) return null;
    const doc = await this.model.findOneAndUpdate(
      { _id: id, customerId },
      { $set: data },
      { returnDocument: 'after', session: currentSession() },
    );
    return doc ? toDomain(doc) : null;
  }

  async delete(customerId: string, id: string) {
    if (!isValidObjectId(id)) return null;
    const doc = await this.model.findOneAndDelete({ _id: id, customerId }, { session: currentSession() });
    return doc ? toDomain(doc) : null;
  }

  async setDefault(customerId: string, id: string) {
    if (!isValidObjectId(id)) return null;
    const target = await this.model.findOne({ _id: id, customerId }).session(currentSession() ?? null);
    if (!target) return null;
    // Unset first so the partial unique index is never violated.
    await this.model.updateMany(
      { customerId, isDefault: true, _id: { $ne: id } },
      { $set: { isDefault: false } },
      { session: currentSession() },
    );
    target.isDefault = true;
    await target.save({ session: currentSession() });
    return toDomain(target);
  }
}
