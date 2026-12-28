import type { SortSpec } from '../../shared/application/pagination.js';
import type { Customer, CustomerStatus } from '../domain/customer.js';

export interface CustomerFilter {
  status?: CustomerStatus;
  tag?: string;
  /** Matches name or phone prefix, case-insensitive. */
  search?: string;
}

/** Port. `create` throws AppError('PHONE_ALREADY_REGISTERED') when the phone exists. */
export abstract class CustomerRepository {
  abstract findById(id: string): Promise<Customer | null>;
  abstract findByIds(ids: string[]): Promise<Customer[]>;
  abstract findByPhone(phone: string): Promise<Customer | null>;
  abstract create(data: { phone: string; firstName: string; lastName: string }): Promise<Customer>;
  abstract updateProfile(
    id: string,
    data: { firstName?: string; lastName?: string },
  ): Promise<Customer | null>;
  abstract setBlocked(id: string, blocked: boolean, reason?: string): Promise<Customer | null>;
  abstract setNotes(id: string, notes: string): Promise<Customer | null>;
  /** Distinct tags in use, sorted, at most `limit`. */
  abstract distinctTags(limit: number): Promise<string[]>;
  abstract setTags(id: string, tags: string[]): Promise<Customer | null>;
  abstract recordLogin(id: string, at: Date): Promise<void>;
  abstract list(
    filter: CustomerFilter,
    page: { skip: number; limit: number },
    sort: SortSpec[],
  ): Promise<{ items: Customer[]; total: number }>;
}
