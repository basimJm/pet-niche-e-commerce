import type { SortSpec, PageRequest } from '../../shared/application/pagination.js';
import type { Area, City } from '../domain/location.js';

export interface CityInput {
  name: City['name'];
  sortOrder: number;
  isActive: boolean;
}
export interface AreaInput {
  cityId: string;
  name: Area['name'];
  deliveryFee: number;
  isActive: boolean;
}
export interface AreaFilter {
  cityId?: string;
  isActive?: boolean;
  search?: string;
}
export interface CityFilter {
  isActive?: boolean;
  search?: string;
}
export interface Page<T> {
  items: T[];
  total: number;
}

export abstract class LocationRepository {
  abstract listCities(filter: CityFilter, page: PageRequest, sort: SortSpec[]): Promise<Page<City>>;
  abstract findCity(id: string): Promise<City | null>;
  abstract createCity(input: CityInput): Promise<City>;
  abstract updateCity(id: string, patch: Partial<CityInput>): Promise<City | null>;
  abstract deleteCity(id: string): Promise<boolean>;
  abstract countAreasInCity(cityId: string): Promise<number>;

  abstract listAreas(filter: AreaFilter, page: PageRequest, sort: SortSpec[]): Promise<Page<Area>>;
  abstract findArea(id: string): Promise<Area | null>;
  abstract createArea(input: AreaInput): Promise<Area>;
  abstract updateArea(id: string, patch: Partial<AreaInput>): Promise<Area | null>;
  abstract deleteArea(id: string): Promise<boolean>;
  /** True when a saved address (or later an order) references the area. */
  abstract isAreaReferenced(areaId: string): Promise<boolean>;
}
