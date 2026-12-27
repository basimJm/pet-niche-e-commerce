import type { Address } from '../addresses/domain/address.js';
import type { Customer } from '../customers/domain/customer.js';

/** The only customer shape sent to customers: no deliveryNotes, tags, status or block data. */
export const customerView = (customer: Customer) => ({
  id: customer.id,
  phone: customer.phone,
  firstName: customer.firstName,
  lastName: customer.lastName,
  createdAt: customer.createdAt,
});

export const addressView = (address: Address) => ({
  id: address.id,
  label: address.label ?? null,
  recipientName: address.recipientName,
  phone: address.phone,
  countryCode: address.countryCode,
  cityId: address.cityId,
  areaId: address.areaId,
  street: address.street,
  building: address.building ?? null,
  apartment: address.apartment ?? null,
  deliveryNotes: address.deliveryNotes ?? null,
  isDefault: address.isDefault,
  createdAt: address.createdAt,
});
