import type { Request } from 'express';
import type { Admin } from '../admins/domain/admin.js';
import type { Customer } from '../customers/domain/customer.js';

export interface AuthenticatedRequest extends Request {
  customer?: Customer;
  admin?: Admin;
}
