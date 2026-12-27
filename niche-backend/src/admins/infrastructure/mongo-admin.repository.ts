import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, type Model } from 'mongoose';
import { AdminRepository } from '../application/admin.repository.js';
import type { Admin } from '../domain/admin.js';
import { AdminDoc, type AdminDocument } from './admin.schema.js';

const toDomain = (doc: AdminDocument): Admin => ({
  id: doc.id as string,
  email: doc.email,
  name: doc.name,
  role: doc.role,
  status: doc.status,
  passwordHash: doc.passwordHash,
  lastLoginAt: doc.lastLoginAt ?? undefined,
  createdAt: doc.createdAt,
});

@Injectable()
export class MongoAdminRepository extends AdminRepository {
  constructor(@InjectModel(AdminDoc.name) private readonly model: Model<AdminDoc>) {
    super();
  }

  async findById(id: string) {
    if (!isValidObjectId(id)) return null;
    const doc = await this.model.findById(id).select('+passwordHash');
    return doc ? toDomain(doc) : null;
  }

  async findByEmail(email: string) {
    const doc = await this.model.findOne({ email: email.toLowerCase() }).select('+passwordHash');
    return doc ? toDomain(doc) : null;
  }

  async create(data: { email: string; name: string; passwordHash: string }) {
    const doc = await this.model.create(data);
    return toDomain(doc);
  }

  async recordLogin(id: string, at: Date) {
    await this.model.updateOne({ _id: id }, { $set: { lastLoginAt: at } });
  }
}
