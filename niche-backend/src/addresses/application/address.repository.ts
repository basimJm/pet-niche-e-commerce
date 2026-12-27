import type { Address, NewAddress } from '../domain/address.js';

/** Port. Every method is scoped by customerId so one customer can never reach another's address. */
export abstract class AddressRepository {
  abstract list(customerId: string): Promise<Address[]>;
  abstract count(customerId: string): Promise<number>;
  abstract find(customerId: string, id: string): Promise<Address | null>;
  abstract create(customerId: string, data: NewAddress, isDefault: boolean): Promise<Address>;
  abstract update(customerId: string, id: string, data: Partial<NewAddress>): Promise<Address | null>;
  abstract delete(customerId: string, id: string): Promise<Address | null>;
  /** Makes exactly one address the default. Returns null if it does not belong to the customer. */
  abstract setDefault(customerId: string, id: string): Promise<Address | null>;
  abstract findNewest(customerId: string): Promise<Address | null>;
}

/** Port to validate that an area belongs to a city (implemented over the locations catalog). */
export abstract class LocationDirectory {
  abstract areaBelongsToCity(areaId: string, cityId: string): Promise<boolean>;
}
