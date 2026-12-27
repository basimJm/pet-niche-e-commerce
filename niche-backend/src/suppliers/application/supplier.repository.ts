import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import type { Supplier, SupplierInput } from '../domain/supplier.js';

export interface SupplierFilter {
  isActive?: boolean;
  search?: string;
}

export interface SupplierProductCounts {
  total: number;
  active: number;
  outOfStock: number;
}

export abstract class SupplierRepository {
  abstract list(filter: SupplierFilter, page: PageRequest, sort: SortSpec[]): Promise<{ items: Supplier[]; total: number }>;
  abstract find(id: string): Promise<Supplier | null>;
  abstract create(input: SupplierInput): Promise<Supplier>;
  abstract update(id: string, patch: Partial<SupplierInput>): Promise<Supplier | null>;
  abstract delete(id: string): Promise<boolean>;
  abstract productCounts(id: string): Promise<SupplierProductCounts>;
  abstract listProducts(
    id: string,
    page: PageRequest,
  ): Promise<{ items: { id: string; name: { ar: string; en: string }; status: string; price: number; supplierCost: number; stock: number }[]; total: number }>;
}
