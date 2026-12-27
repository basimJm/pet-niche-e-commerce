import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Types, type Connection, type Model } from 'mongoose';
import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import { escapeRegex } from '../../shared/infrastructure/mongo/escape-regex.js';
import { SupplierRepository, type SupplierFilter } from '../application/supplier.repository.js';
import type { Supplier, SupplierInput } from '../domain/supplier.js';
import { SupplierDoc, type SupplierDocument } from './supplier.schema.js';

const toSupplier = (doc: SupplierDocument): Supplier => ({
  id: doc.id as string,
  name: doc.name,
  company: doc.company,
  contactPerson: doc.contactPerson,
  phone: doc.phone,
  whatsapp: doc.whatsapp,
  email: doc.email,
  address: doc.address,
  isActive: doc.isActive,
  notes: doc.notes,
  createdAt: doc.createdAt,
});

@Injectable()
export class MongoSupplierRepository extends SupplierRepository {
  constructor(
    @InjectModel(SupplierDoc.name) private readonly model: Model<SupplierDoc>,
    @InjectConnection() private readonly connection: Connection,
  ) {
    super();
  }

  async list(filter: SupplierFilter, page: PageRequest, sort: SortSpec[]) {
    const query: Record<string, unknown> = {};
    if (filter.isActive !== undefined) query.isActive = filter.isActive;
    if (filter.search) {
      const rx = new RegExp(escapeRegex(filter.search), 'i');
      query.$or = [{ name: rx }, { company: rx }, { contactPerson: rx }, { phone: rx }, { email: rx }];
    }
    const sortSpec = Object.fromEntries([...sort.map((s) => [s.field, s.direction] as const), ['_id', 1] as const]);
    const [docs, total] = await Promise.all([
      this.model.find(query).sort(sortSpec).skip(page.skip).limit(page.limit),
      this.model.countDocuments(query),
    ]);
    return { items: docs.map(toSupplier), total };
  }

  async find(id: string) {
    if (!isValidObjectId(id)) return null;
    const doc = await this.model.findById(id);
    return doc ? toSupplier(doc) : null;
  }

  async create(input: SupplierInput) {
    return toSupplier(await this.model.create(input));
  }

  async update(id: string, patch: Partial<SupplierInput>) {
    if (!isValidObjectId(id)) return null;
    const doc = await this.model.findByIdAndUpdate(id, { $set: patch }, { returnDocument: 'after' });
    return doc ? toSupplier(doc) : null;
  }

  async delete(id: string) {
    return (await this.model.deleteOne({ _id: id })).deletedCount === 1;
  }

  async productCounts(id: string) {
    const products = this.connection.collection('products');
    const supplierId = new Types.ObjectId(id);
    const [total, active, outOfStock] = await Promise.all([
      products.countDocuments({ supplierId }),
      products.countDocuments({ supplierId, status: 'active' }),
      products.countDocuments({ supplierId, status: 'out_of_stock' }),
    ]);
    return { total, active, outOfStock };
  }

  async listProducts(id: string, page: PageRequest) {
    const query = { supplierId: new Types.ObjectId(id) };
    const products = this.connection.collection('products');
    const [rows, total] = await Promise.all([
      products.find(query).sort({ createdAt: -1 }).skip(page.skip).limit(page.limit).toArray(),
      products.countDocuments(query),
    ]);
    return {
      items: rows.map((p) => ({
        id: String(p._id),
        name: p.name as { ar: string; en: string },
        status: p.status as string,
        price: p.price as number,
        supplierCost: p.supplierCost as number,
        stock: ((p.variants as { quantity?: number }[] | undefined) ?? []).reduce((sum, v) => sum + (v.quantity ?? 0), 0),
      })),
      total,
    };
  }
}
