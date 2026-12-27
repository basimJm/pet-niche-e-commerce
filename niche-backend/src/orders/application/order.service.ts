import { Injectable } from '@nestjs/common';
import { ProductService } from '../../products/application/product.service.js';
import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import { AppError } from '../../shared/domain/app-error.js';
import type { Order } from '../domain/order.js';
import { planCorrection, planRefund, planShipmentUpdate, planStatusChange, planSupplierStatus, planSwitch, type Replacement, type StatusInput } from '../domain/order-plans.js';
import type { OrderStatus, SupplierStatus } from '../domain/order-status.js';
import { DeliveryCompanyDirectory, OrderRepository, type OrderFilter } from './order.repository.js';
import { OrderWorkflow } from './order-workflow.js';

export interface SwitchItemInput {
  itemId: string;
  productId: string;
  variantId: string;
  /** Defaults to the replacement product's own cost. */
  supplierCost?: number;
  restoreOldStock?: boolean;
}

@Injectable()
export class OrderService {
  constructor(
    private readonly repo: OrderRepository,
    private readonly workflow: OrderWorkflow,
    private readonly products: ProductService,
    private readonly companies: DeliveryCompanyDirectory,
  ) {}

  // Customer side: every lookup is scoped by customerId, so other people's orders are simply "not found".
  listForCustomer(customerId: string, statuses: OrderStatus[] | undefined, page: PageRequest, sort: SortSpec[]) {
    return this.repo.list({ customerId, statuses }, page, sort);
  }

  async getForCustomer(customerId: string, idOrNumber: string): Promise<Order> {
    const order = await this.repo.findByIdOrNumber(idOrNumber, customerId);
    if (!order) throw new AppError('RESOURCE_NOT_FOUND');
    return order;
  }

  async cancelByCustomer(customerId: string, idOrNumber: string, now = new Date()): Promise<Order> {
    const order = await this.getForCustomer(customerId, idOrNumber);
    return this.workflow.apply(order.id, { type: 'customer', id: customerId }, (current) => planStatusChange(current, 'CANCELLED', {}, now, 'customer'), {
      customerCancel: true,
      now,
    });
  }

  // Admin side.
  list(filter: OrderFilter, page: PageRequest, sort: SortSpec[]) {
    return this.repo.list(filter, page, sort);
  }

  async get(id: string): Promise<Order> {
    const order = await this.repo.findByIdOrNumber(id);
    if (!order) throw new AppError('RESOURCE_NOT_FOUND');
    return order;
  }

  async transition(id: string, adminId: string, to: OrderStatus, input: StatusInput, now = new Date()): Promise<Order> {
    if (input.companyId && !(await this.companies.exists(input.companyId))) {
      throw new AppError('CATALOG_REFERENCE_INVALID', { details: [{ field: 'companyId', rule: 'isMongoId' }] });
    }
    return this.workflow.apply(id, { type: 'admin', id: adminId }, (order) => planStatusChange(order, to, input, now, 'admin'), { now });
  }

  updateSupplier(id: string, adminId: string, supplierId: string, status: SupplierStatus, now = new Date()) {
    return this.workflow.apply(id, { type: 'admin', id: adminId }, (order) => planSupplierStatus(order, supplierId, status), { now });
  }

  async switchSuppliers(id: string, adminId: string, items: SwitchItemInput[], reason: string | undefined, now = new Date()) {
    const replacements: Replacement[] = [];
    for (const item of items) {
      const product = await this.products.findById(item.productId);
      const variant = product?.variants.find((v) => v.id === item.variantId);
      if (!product || !variant || product.status !== 'active' || !product.supplierId) {
        throw new AppError('CATALOG_REFERENCE_INVALID', { details: [{ field: 'productId', rule: 'isMongoId' }] });
      }
      replacements.push({
        itemId: item.itemId,
        productId: product.id,
        variantId: variant.id,
        supplierId: product.supplierId,
        supplierCost: item.supplierCost ?? product.supplierCost,
        restoreOldStock: item.restoreOldStock,
      });
    }
    return this.workflow.apply(id, { type: 'admin', id: adminId }, (order) => planSwitch(order, replacements, adminId, now, reason), { now });
  }

  recordRefund(id: string, adminId: string, input: { amount: number; supplierRefund?: number; supplierId?: string; note?: string }, now = new Date()) {
    return this.workflow.apply(id, { type: 'admin', id: adminId }, (order) => planRefund(order, input, adminId, now), { now });
  }

  updateShipment(id: string, adminId: string, patch: Pick<StatusInput, 'cost' | 'trackingNumber' | 'personName' | 'personPhone'>, now = new Date()) {
    return this.workflow.apply(id, { type: 'admin', id: adminId }, (order) => planShipmentUpdate(order, patch), { now });
  }

  correctLastStatus(id: string, adminId: string, reason: string, notifyCustomer: boolean, now = new Date()) {
    return this.workflow.apply(id, { type: 'admin', id: adminId }, (order) => planCorrection(order, reason, notifyCustomer), { now });
  }

  async setNotes(id: string, notes: string): Promise<Order> {
    const order = await this.repo.setNotes(id, notes);
    if (!order) throw new AppError('RESOURCE_NOT_FOUND');
    return order;
  }
}
