import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Types, type Connection, type Model } from 'mongoose';
import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import { escapeRegex } from '../../shared/infrastructure/mongo/escape-regex.js';
import {
  LocationRepository,
  type AreaFilter,
  type AreaInput,
  type CityFilter,
  type CityInput,
} from '../application/location.repository.js';
import type { Area, City } from '../domain/location.js';
import { AreaDoc, CityDoc, type AreaDocument, type CityDocument } from './location.schema.js';

const toCity = (doc: CityDocument): City => ({
  id: doc.id as string,
  name: { ar: doc.name.ar, en: doc.name.en },
  sortOrder: doc.sortOrder,
  isActive: doc.isActive,
  createdAt: doc.createdAt,
});

const toArea = (doc: AreaDocument): Area => ({
  id: doc.id as string,
  cityId: doc.cityId.toString(),
  name: { ar: doc.name.ar, en: doc.name.en },
  deliveryFee: doc.deliveryFee,
  isActive: doc.isActive,
  createdAt: doc.createdAt,
});

const sortObject = (sort: SortSpec[]) => Object.fromEntries(sort.map((s) => [s.field, s.direction]));

@Injectable()
export class MongoLocationRepository extends LocationRepository {
  constructor(
    @InjectModel(CityDoc.name) private readonly cities: Model<CityDoc>,
    @InjectModel(AreaDoc.name) private readonly areas: Model<AreaDoc>,
    @InjectConnection() private readonly connection: Connection,
  ) {
    super();
  }

  private nameSearch(search?: string) {
    if (!search) return {};
    const rx = new RegExp(escapeRegex(search), 'i');
    return { $or: [{ 'name.ar': rx }, { 'name.en': rx }] };
  }

  async listCities(filter: CityFilter, page: PageRequest, sort: SortSpec[]) {
    const query = {
      ...(filter.isActive === undefined ? {} : { isActive: filter.isActive }),
      ...this.nameSearch(filter.search),
    };
    const [docs, total] = await Promise.all([
      this.cities.find(query).sort(sortObject(sort)).skip(page.skip).limit(page.limit),
      this.cities.countDocuments(query),
    ]);
    return { items: docs.map(toCity), total };
  }

  async findCity(id: string) {
    if (!isValidObjectId(id)) return null;
    const doc = await this.cities.findById(id);
    return doc ? toCity(doc) : null;
  }

  async createCity(input: CityInput) {
    return toCity(await this.cities.create(input));
  }

  async updateCity(id: string, patch: Partial<CityInput>) {
    if (!isValidObjectId(id)) return null;
    const doc = await this.cities.findByIdAndUpdate(id, { $set: patch }, { returnDocument: 'after' });
    return doc ? toCity(doc) : null;
  }

  async deleteCity(id: string) {
    return (await this.cities.deleteOne({ _id: id })).deletedCount === 1;
  }

  countAreasInCity(cityId: string) {
    return this.areas.countDocuments({ cityId: new Types.ObjectId(cityId) });
  }

  async listAreas(filter: AreaFilter, page: PageRequest, sort: SortSpec[]) {
    const query = {
      ...(filter.cityId ? { cityId: new Types.ObjectId(filter.cityId) } : {}),
      ...(filter.isActive === undefined ? {} : { isActive: filter.isActive }),
      ...this.nameSearch(filter.search),
    };
    const [docs, total] = await Promise.all([
      this.areas.find(query).sort(sortObject(sort)).skip(page.skip).limit(page.limit),
      this.areas.countDocuments(query),
    ]);
    return { items: docs.map(toArea), total };
  }

  async findArea(id: string) {
    if (!isValidObjectId(id)) return null;
    const doc = await this.areas.findById(id);
    return doc ? toArea(doc) : null;
  }

  async createArea(input: AreaInput) {
    return toArea(await this.areas.create({ ...input, cityId: new Types.ObjectId(input.cityId) }));
  }

  async updateArea(id: string, patch: Partial<AreaInput>) {
    if (!isValidObjectId(id)) return null;
    const { cityId, ...rest } = patch;
    const set = cityId ? { ...rest, cityId: new Types.ObjectId(cityId) } : rest;
    const doc = await this.areas.findByIdAndUpdate(id, { $set: set }, { returnDocument: 'after' });
    return doc ? toArea(doc) : null;
  }

  async deleteArea(id: string) {
    return (await this.areas.deleteOne({ _id: id })).deletedCount === 1;
  }

  async isAreaReferenced(areaId: string) {
    const found = await this.connection
      .collection('addresses')
      .findOne({ areaId: new Types.ObjectId(areaId) }, { projection: { _id: 1 } });
    return found !== null;
  }
}
