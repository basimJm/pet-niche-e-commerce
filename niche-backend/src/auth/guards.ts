import { createParamDecorator, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { AdminAuthService } from '../admins/application/admin-auth.service.js';
import type { Admin } from '../admins/domain/admin.js';
import { CustomerAuthService } from '../customers/application/customer-auth.service.js';
import type { Customer } from '../customers/domain/customer.js';
import { SessionService } from '../sessions/application/session.service.js';
import { AppConfig } from '../shared/config/app-config.module.js';
import { AppError } from '../shared/domain/app-error.js';
import type { AuthenticatedRequest } from './auth-request.js';

function bearer(request: AuthenticatedRequest): string | undefined {
  const header = request.headers.authorization;
  if (!header?.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim() || undefined;
}

@Injectable()
export class CustomerAuthGuard implements CanActivate {
  constructor(
    private readonly sessions: SessionService,
    private readonly customers: CustomerAuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = bearer(request);
    const id = token ? await this.sessions.verifyAccess('customer', token) : undefined;
    if (!id) throw new AppError('UNAUTHENTICATED');
    const customer = await this.customers.findById(id);
    if (!customer) throw new AppError('UNAUTHENTICATED');
    if (customer.status === 'blocked') throw new AppError('ACCOUNT_BLOCKED');
    request.customer = customer;
    return true;
  }
}

/** Identifies the customer when a valid token is sent; otherwise (or if blocked) the request stays anonymous. */
@Injectable()
export class OptionalCustomerAuthGuard implements CanActivate {
  constructor(
    private readonly sessions: SessionService,
    private readonly customers: CustomerAuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = bearer(request);
    const id = token ? await this.sessions.verifyAccess('customer', token) : undefined;
    const customer = id ? await this.customers.findById(id) : undefined;
    if (customer && customer.status !== 'blocked') request.customer = customer;
    return true;
  }
}

@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(
    private readonly sessions: SessionService,
    private readonly admins: AdminAuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = bearer(request);
    const id = token ? await this.sessions.verifyAccess('admin', token) : undefined;
    if (!id) throw new AppError('UNAUTHENTICATED');
    const admin = await this.admins.findActive(id);
    if (!admin) throw new AppError('UNAUTHENTICATED');
    request.admin = admin;
    return true;
  }
}

/**
 * CSRF defense for cookie-authenticated endpoints: when the browser sends an Origin
 * header it must be one of CORS_ORIGINS. Non-browser clients send no Origin.
 */
@Injectable()
export class TrustedOriginGuard implements CanActivate {
  constructor(private readonly config: AppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const origin = request.headers.origin;
    if (origin && !this.config.get('CORS_ORIGINS').includes(origin)) {
      throw new AppError('FORBIDDEN');
    }
    return true;
  }
}

export const CurrentCustomer = createParamDecorator((_data: unknown, context: ExecutionContext): Customer => {
  return context.switchToHttp().getRequest<AuthenticatedRequest>().customer as Customer;
});

export const CurrentAdmin = createParamDecorator((_data: unknown, context: ExecutionContext): Admin => {
  return context.switchToHttp().getRequest<AuthenticatedRequest>().admin as Admin;
});
