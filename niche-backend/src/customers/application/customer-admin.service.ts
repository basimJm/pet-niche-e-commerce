import { Injectable } from '@nestjs/common';
import { SessionService } from '../../sessions/application/session.service.js';
import type { SortSpec } from '../../shared/application/pagination.js';
import { AppError } from '../../shared/domain/app-error.js';
import type { Customer } from '../domain/customer.js';
import { CustomerRepository, type CustomerFilter } from './customer.repository.js';

/** Upper bound for the tag list, so one odd data set cannot make the response huge. */
export const TAG_LIST_LIMIT = 200;

@Injectable()
export class CustomerAdminService {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly sessions: SessionService,
  ) {}

  list(filter: CustomerFilter, page: { skip: number; limit: number }, sort: SortSpec[]) {
    return this.customers.list(filter, page, sort);
  }

  /** Display name and phone per customer id; ids of deleted customers are absent. */
  async labels(ids: string[]): Promise<Map<string, { name: string; phone: string }>> {
    const customers = await this.customers.findByIds([...new Set(ids)]);
    return new Map(customers.map((c) => [c.id, { name: `${c.firstName} ${c.lastName}`.trim(), phone: c.phone }]));
  }

  distinctTags() {
    return this.customers.distinctTags(TAG_LIST_LIMIT);
  }

  private required(customer: Customer | null): Customer {
    if (!customer) throw new AppError('RESOURCE_NOT_FOUND');
    return customer;
  }

  async get(id: string) {
    return this.required(await this.customers.findById(id));
  }

  async setBlocked(id: string, blocked: boolean, reason?: string) {
    const customer = this.required(await this.customers.setBlocked(id, blocked, reason));
    // Revoking every refresh token ends all sessions; the auth guard rejects live access tokens.
    if (blocked) await this.sessions.revokeAll('customer', id);
    return customer;
  }

  async setNotes(id: string, notes: string) {
    return this.required(await this.customers.setNotes(id, notes));
  }

  async setTags(id: string, tags: string[]) {
    const unique = [...new Set(tags.map((tag) => tag.trim()).filter(Boolean))];
    return this.required(await this.customers.setTags(id, unique));
  }
}
