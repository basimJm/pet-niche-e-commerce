import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, type Model } from 'mongoose';
import type { SortSpec } from '../../shared/application/pagination.js';
import { AppError } from '../../shared/domain/app-error.js';
import { currentSession } from '../../shared/infrastructure/mongo/mongo-unit-of-work.js';
import { CustomerRepository, type CustomerFilter } from '../application/customer.repository.js';
import type { Customer } from '../domain/customer.js';
import { CustomerDoc, type CustomerDocument } from './customer.schema.js';

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function toDomain(doc: CustomerDocument): Customer {
  return {
    id: doc.id as string,
    phone: doc.phone,
    firstName: doc.firstName,
    lastName: doc.lastName,
    status: doc.status,
    blockedAt: doc.blockedAt ?? undefined,
    blockReason: doc.blockReason ?? undefined,
    notes: doc.notes ?? '',
    tags: doc.tags ?? [],
    lastLoginAt: doc.lastLoginAt ?? undefined,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

@Injectable()
export class MongoCustomerRepository extends CustomerRepository {
  constructor(@InjectModel(CustomerDoc.name) private readonly model: Model<CustomerDoc>) {
    super();
  }

  async findById(id: string) {
    if (!isValidObjectId(id)) return null;
    const doc = await this.model.findById(id).session(currentSession() ?? null);
    return doc ? toDomain(doc) : null;
  }

  async findByIds(ids: string[]) {
    const valid = ids.filter((id) => isValidObjectId(id));
    if (!valid.length) return [];
    const docs = await this.model.find({ _id: { $in: valid } }).session(currentSession() ?? null);
    return docs.map(toDomain);
  }

  async findByPhone(phone: string) {
    const doc = await this.model.findOne({ phone }).session(currentSession() ?? null);
    return doc ? toDomain(doc) : null;
  }

  async create(data: { phone: string; firstName: string; lastName: string }) {
    try {
      const [doc] = await this.model.create([data], { session: currentSession() });
      return toDomain(doc as CustomerDocument);
    } catch (error) {
      if ((error as { code?: number }).code === 11000) {
        throw new AppError('PHONE_ALREADY_REGISTERED', { cause: error });
      }
      throw error;
    }
  }

  private async update(id: string, update: Record<string, unknown>) {
    if (!isValidObjectId(id)) return null;
    const doc = await this.model.findByIdAndUpdate(id, update, {
      returnDocument: 'after',
      session: currentSession(),
    });
    return doc ? toDomain(doc) : null;
  }

  updateProfile(id: string, data: { firstName?: string; lastName?: string }) {
    return this.update(id, { $set: data });
  }

  setBlocked(id: string, blocked: boolean, reason?: string) {
    return blocked
      ? this.update(id, {
          $set: { status: 'blocked', blockedAt: new Date(), blockReason: reason ?? null },
        })
      : this.update(id, {
          $set: { status: 'active' },
          $unset: { blockedAt: '', blockReason: '' },
        });
  }

  setNotes(id: string, notes: string) {
    return this.update(id, { $set: { notes } });
  }

  async distinctTags(limit: number) {
    const rows = await this.model.aggregate<{ _id: string }>([
      { $unwind: '$tags' },
      { $group: { _id: '$tags' } },
      { $sort: { _id: 1 } },
      { $limit: limit },
    ]);
    return rows.map((row) => row._id);
  }

  setTags(id: string, tags: string[]) {
    return this.update(id, { $set: { tags } });
  }

  async recordLogin(id: string, at: Date) {
    await this.update(id, { $set: { lastLoginAt: at } });
  }

  async list(
    filter: CustomerFilter,
    page: { skip: number; limit: number },
    sort: SortSpec[],
  ) {
    const query: Record<string, unknown> = {};
    if (filter.status) query.status = filter.status;
    if (filter.tag) query.tags = filter.tag;
    if (filter.search) {
      const rx = new RegExp(escapeRegex(filter.search.trim()), 'i');
      query.$or = [{ firstName: rx }, { lastName: rx }, { phone: rx }];
    }
    const sortObj = Object.fromEntries(sort.map((s) => [s.field, s.direction]));
    const [docs, total] = await Promise.all([
      this.model.find(query).sort({ ...sortObj, _id: -1 }).skip(page.skip).limit(page.limit),
      this.model.countDocuments(query),
    ]);
    return { items: docs.map(toDomain), total };
  }
}
