import { Injectable } from '@nestjs/common';
import { OrderRepository } from '../../orders/application/order.repository.js';
import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import { AppError } from '../../shared/domain/app-error.js';
import type { Supplier, SupplierInput } from '../domain/supplier.js';
import { SupplierRepository, type SupplierFilter } from './supplier.repository.js';

@Injectable()
export class SupplierService {
  constructor(
    private readonly repo: SupplierRepository,
    private readonly orders: OrderRepository,
  ) {}

  list(filter: SupplierFilter, page: PageRequest, sort: SortSpec[]) {
    return this.repo.list(filter, page, sort);
  }

  async get(id: string): Promise<Supplier> {
    const supplier = await this.repo.find(id);
    if (!supplier) throw new AppError('RESOURCE_NOT_FOUND');
    return supplier;
  }

  create(input: SupplierInput) {
    return this.repo.create(input);
  }

  async update(id: string, patch: Partial<SupplierInput>): Promise<Supplier> {
    const supplier = await this.repo.update(id, patch);
    if (!supplier) throw new AppError('RESOURCE_NOT_FOUND');
    return supplier;
  }

  /** A supplier with products or orders is part of the history; deactivate it instead. */
  async delete(id: string): Promise<void> {
    await this.get(id);
    const products = await this.repo.productCounts(id);
    if (products.total > 0 || (await this.orders.countBySupplier(id)) > 0) throw new AppError('RESOURCE_IN_USE');
    await this.repo.delete(id);
  }

  productCounts(id: string) {
    return this.repo.productCounts(id);
  }

  listProducts(id: string, page: PageRequest) {
    return this.repo.listProducts(id, page);
  }
}
