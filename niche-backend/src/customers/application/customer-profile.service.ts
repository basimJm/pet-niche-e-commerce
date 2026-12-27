import { Injectable } from '@nestjs/common';
import { AppError } from '../../shared/domain/app-error.js';
import { CustomerRepository } from './customer.repository.js';

@Injectable()
export class CustomerProfileService {
  constructor(private readonly customers: CustomerRepository) {}

  async update(id: string, data: { firstName?: string; lastName?: string }) {
    const clean = {
      ...(data.firstName !== undefined ? { firstName: data.firstName.trim() } : {}),
      ...(data.lastName !== undefined ? { lastName: data.lastName.trim() } : {}),
    };
    const customer = await this.customers.updateProfile(id, clean);
    if (!customer) throw new AppError('RESOURCE_NOT_FOUND');
    return customer;
  }
}
