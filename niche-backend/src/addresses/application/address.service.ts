import { Injectable } from '@nestjs/common';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { AppError } from '../../shared/domain/app-error.js';
import { normalizePhone } from '../../shared/domain/phone-number.js';
import type { Address, NewAddress } from '../domain/address.js';
import { AddressRepository, LocationDirectory } from './address.repository.js';

@Injectable()
export class AddressService {
  constructor(
    private readonly config: AppConfig,
    private readonly addresses: AddressRepository,
    private readonly locations: LocationDirectory,
  ) {}

  list(customerId: string) {
    return this.addresses.list(customerId);
  }

  async get(customerId: string, id: string): Promise<Address> {
    const address = await this.addresses.find(customerId, id);
    if (!address) throw new AppError('RESOURCE_NOT_FOUND');
    return address;
  }

  private normalizePhone(phone: string): string {
    const normalized = normalizePhone(phone, this.config.get('DEFAULT_PHONE_COUNTRY'));
    if (!normalized) {
      throw new AppError('VALIDATION_FAILED', { details: [{ field: 'phone', rule: 'isPhone' }] });
    }
    return normalized;
  }

  private async assertLocation(areaId: string, cityId: string) {
    if (!(await this.locations.areaBelongsToCity(areaId, cityId))) {
      throw new AppError('LOCATION_INVALID');
    }
  }

  async create(
    customerId: string,
    input: Omit<NewAddress, 'countryCode'> & { countryCode?: string },
    makeDefault = false,
  ): Promise<Address> {
    if ((await this.addresses.count(customerId)) >= this.config.get('MAX_ADDRESSES_PER_CUSTOMER')) {
      throw new AppError('ADDRESS_LIMIT_REACHED');
    }
    await this.assertLocation(input.areaId, input.cityId);
    const data: NewAddress = {
      ...input,
      phone: this.normalizePhone(input.phone),
      countryCode: input.countryCode ?? this.config.get('DEFAULT_PHONE_COUNTRY'),
    };
    // The first address is always the default.
    const isFirst = (await this.addresses.count(customerId)) === 0;
    const created = await this.addresses.create(customerId, data, false);
    if (isFirst || makeDefault) {
      return (await this.addresses.setDefault(customerId, created.id)) ?? created;
    }
    return created;
  }

  async update(customerId: string, id: string, data: Partial<NewAddress>): Promise<Address> {
    const current = await this.get(customerId, id);
    if (data.cityId !== undefined || data.areaId !== undefined) {
      await this.assertLocation(data.areaId ?? current.areaId, data.cityId ?? current.cityId);
    }
    const patch = data.phone === undefined ? data : { ...data, phone: this.normalizePhone(data.phone) };
    const updated = await this.addresses.update(customerId, id, patch);
    if (!updated) throw new AppError('RESOURCE_NOT_FOUND');
    return updated;
  }

  async remove(customerId: string, id: string): Promise<void> {
    const removed = await this.addresses.delete(customerId, id);
    if (!removed) throw new AppError('RESOURCE_NOT_FOUND');
    if (removed.isDefault) {
      const newest = await this.addresses.findNewest(customerId);
      if (newest) await this.addresses.setDefault(customerId, newest.id);
    }
  }

  async setDefault(customerId: string, id: string): Promise<Address> {
    const updated = await this.addresses.setDefault(customerId, id);
    if (!updated) throw new AppError('RESOURCE_NOT_FOUND');
    return updated;
  }
}
