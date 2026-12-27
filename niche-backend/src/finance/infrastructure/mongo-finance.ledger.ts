import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Types, type Connection, type Model } from 'mongoose';
import { FinanceLedger, ProductCategoryLookup, type DeliverySettlement, type LedgerFilter, type SupplierPayment } from '../application/finance.repository.js';
import { DeliverySettlementDoc, SupplierPaymentDoc } from './finance.schema.js';

const DUPLICATE_KEY = 11000;

const where = (filter: LedgerFilter, dateField: string) => {
  const query: Record<string, unknown> = {};
  if (filter.orderIds) query.orderId = { $in: filter.orderIds };
  if (filter.from || filter.to) query[dateField] = { ...(filter.from ? { $gte: filter.from } : {}), ...(filter.to ? { $lt: filter.to } : {}) };
  return query;
};

@Injectable()
export class MongoFinanceLedger extends FinanceLedger {
  constructor(
    @InjectModel(SupplierPaymentDoc.name) private readonly payments: Model<SupplierPaymentDoc>,
    @InjectModel(DeliverySettlementDoc.name) private readonly settlements: Model<DeliverySettlementDoc>,
  ) {
    super();
  }

  async listPayments(filter: LedgerFilter & { supplierId?: string }) {
    const query = { ...where(filter, 'paidAt'), ...(filter.supplierId ? { supplierId: filter.supplierId } : {}) };
    return this.payments.find(query).sort({ paidAt: -1 }).lean<SupplierPayment[]>();
  }

  async addPayment(payment: SupplierPayment) {
    try {
      await this.payments.create(payment);
      return true;
    } catch (error) {
      if ((error as { code?: number }).code === DUPLICATE_KEY) return false;
      throw error;
    }
  }

  async removePayment(orderId: string, supplierId: string) {
    return (await this.payments.deleteOne({ orderId, supplierId })).deletedCount === 1;
  }

  async listSettlements(filter: LedgerFilter & { companyId?: string }) {
    const query = { ...where(filter, 'receivedAt'), ...(filter.companyId ? { companyId: filter.companyId } : {}) };
    return this.settlements.find(query).sort({ receivedAt: -1 }).lean<DeliverySettlement[]>();
  }

  async addSettlement(settlement: DeliverySettlement) {
    try {
      await this.settlements.create(settlement);
      return true;
    } catch (error) {
      if ((error as { code?: number }).code === DUPLICATE_KEY) return false;
      throw error;
    }
  }

  async removeSettlement(orderId: string, attemptId: string) {
    return (await this.settlements.deleteOne({ orderId, attemptId })).deletedCount === 1;
  }
}

@Injectable()
export class MongoProductCategoryLookup extends ProductCategoryLookup {
  constructor(@InjectConnection() private readonly connection: Connection) {
    super();
  }

  async categoriesOf(productIds: string[]) {
    const ids = [...new Set(productIds)].filter((id) => isValidObjectId(id)).map((id) => new Types.ObjectId(id));
    const products = await this.connection.collection('products').find({ _id: { $in: ids } }, { projection: { categoryId: 1 } }).toArray();
    const categoryIds = [...new Set(products.map((p) => String(p.categoryId)))].map((id) => new Types.ObjectId(id));
    const categories = await this.connection.collection('categories').find({ _id: { $in: categoryIds } }, { projection: { name: 1 } }).toArray();
    const names = new Map(categories.map((c) => [String(c._id), c.name as { ar: string; en: string }]));
    const result = new Map<string, { id: string; name: { ar: string; en: string } }>();
    for (const product of products) {
      const categoryId = String(product.categoryId);
      const name = names.get(categoryId);
      if (name) result.set(String(product._id), { id: categoryId, name });
    }
    return result;
  }
}
