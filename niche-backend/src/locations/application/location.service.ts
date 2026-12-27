import { Injectable } from '@nestjs/common';
import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import { AppError } from '../../shared/domain/app-error.js';
import type { Area, City } from '../domain/location.js';
import {
  LocationRepository,
  type AreaFilter,
  type AreaInput,
  type CityFilter,
  type CityInput,
} from './location.repository.js';

@Injectable()
export class LocationService {
  constructor(private readonly repo: LocationRepository) {}

  listCities(filter: CityFilter, page: PageRequest, sort: SortSpec[]) {
    return this.repo.listCities(filter, page, sort);
  }

  async getCity(id: string): Promise<City> {
    const city = await this.repo.findCity(id);
    if (!city) throw new AppError('RESOURCE_NOT_FOUND');
    return city;
  }

  createCity(input: CityInput) {
    return this.repo.createCity(input);
  }

  async updateCity(id: string, patch: Partial<CityInput>): Promise<City> {
    const city = await this.repo.updateCity(id, patch);
    if (!city) throw new AppError('RESOURCE_NOT_FOUND');
    return city;
  }

  async deleteCity(id: string): Promise<void> {
    await this.getCity(id);
    if ((await this.repo.countAreasInCity(id)) > 0) throw new AppError('RESOURCE_IN_USE');
    await this.repo.deleteCity(id);
  }

  listAreas(filter: AreaFilter, page: PageRequest, sort: SortSpec[]) {
    return this.repo.listAreas(filter, page, sort);
  }

  async getArea(id: string): Promise<Area> {
    const area = await this.repo.findArea(id);
    if (!area) throw new AppError('RESOURCE_NOT_FOUND');
    return area;
  }

  async createArea(input: AreaInput): Promise<Area> {
    if (!(await this.repo.findCity(input.cityId))) {
      throw new AppError('CATALOG_REFERENCE_INVALID', { details: [{ field: 'cityId', rule: 'isMongoId' }] });
    }
    return this.repo.createArea(input);
  }

  async updateArea(id: string, patch: Partial<AreaInput>): Promise<Area> {
    if (patch.cityId && !(await this.repo.findCity(patch.cityId))) {
      throw new AppError('CATALOG_REFERENCE_INVALID', { details: [{ field: 'cityId', rule: 'isMongoId' }] });
    }
    const area = await this.repo.updateArea(id, patch);
    if (!area) throw new AppError('RESOURCE_NOT_FOUND');
    return area;
  }

  async deleteArea(id: string): Promise<void> {
    await this.getArea(id);
    if (await this.repo.isAreaReferenced(id)) throw new AppError('RESOURCE_IN_USE');
    await this.repo.deleteArea(id);
  }
}
