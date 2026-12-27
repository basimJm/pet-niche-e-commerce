import { Injectable } from '@nestjs/common';
import { LocationService } from '../../locations/application/location.service.js';
import { OrderRepository } from '../../orders/application/order.repository.js';
import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import { AppError } from '../../shared/domain/app-error.js';
import type { DeliveryCompany, DeliveryCompanyInput } from '../domain/delivery-company.js';
import { DeliveryCompanyRepository, type DeliveryCompanyFilter } from './delivery-company.repository.js';

@Injectable()
export class DeliveryCompanyService {
  constructor(
    private readonly repo: DeliveryCompanyRepository,
    private readonly orders: OrderRepository,
    private readonly locations: LocationService,
  ) {}

  list(filter: DeliveryCompanyFilter, page: PageRequest, sort: SortSpec[]) {
    return this.repo.list(filter, page, sort);
  }

  async get(id: string): Promise<DeliveryCompany> {
    const company = await this.repo.find(id);
    if (!company) throw new AppError('RESOURCE_NOT_FOUND');
    return company;
  }

  create(input: DeliveryCompanyInput) {
    return this.repo.create(input);
  }

  async update(id: string, patch: Partial<DeliveryCompanyInput>): Promise<DeliveryCompany> {
    const company = await this.repo.update(id, patch);
    if (!company) throw new AppError('RESOURCE_NOT_FOUND');
    return company;
  }

  /** A company that has delivered (or tried to deliver) anything is part of the history; deactivate it instead. */
  async delete(id: string): Promise<void> {
    await this.get(id);
    if ((await this.orders.countByDeliveryCompany(id)) > 0) throw new AppError('RESOURCE_IN_USE');
    await this.repo.delete(id);
  }

  async setZoneCost(id: string, areaId: string, cost: number): Promise<DeliveryCompany> {
    await this.get(id);
    try {
      await this.locations.getArea(areaId);
    } catch {
      throw new AppError('CATALOG_REFERENCE_INVALID', { details: [{ field: 'areaId', rule: 'isMongoId' }] });
    }
    const company = await this.repo.setZoneCost(id, areaId, cost);
    if (!company) throw new AppError('RESOURCE_NOT_FOUND');
    return company;
  }

  async removeZoneCost(id: string, areaId: string): Promise<DeliveryCompany> {
    const company = await this.repo.removeZoneCost(id, areaId);
    if (!company) throw new AppError('RESOURCE_NOT_FOUND');
    return company;
  }

  /** The configured cost of delivering to an area, or null when the company has none set. */
  async costFor(id: string, areaId: string): Promise<number | null> {
    const company = await this.get(id);
    return company.zoneCosts.find((z) => z.areaId === areaId)?.cost ?? null;
  }
}
