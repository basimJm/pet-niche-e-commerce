import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import type { DeliveryCompany, DeliveryCompanyInput } from '../domain/delivery-company.js';

export interface DeliveryCompanyFilter {
  isActive?: boolean;
  search?: string;
}

export abstract class DeliveryCompanyRepository {
  abstract list(filter: DeliveryCompanyFilter, page: PageRequest, sort: SortSpec[]): Promise<{ items: DeliveryCompany[]; total: number }>;
  abstract find(id: string): Promise<DeliveryCompany | null>;
  abstract create(input: DeliveryCompanyInput): Promise<DeliveryCompany>;
  abstract update(id: string, patch: Partial<DeliveryCompanyInput>): Promise<DeliveryCompany | null>;
  abstract delete(id: string): Promise<boolean>;
  /** Sets (or replaces) the cost for one area. */
  abstract setZoneCost(id: string, areaId: string, cost: number): Promise<DeliveryCompany | null>;
  abstract removeZoneCost(id: string, areaId: string): Promise<DeliveryCompany | null>;
}
