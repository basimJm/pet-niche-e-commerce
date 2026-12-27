import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AddressService } from '../../addresses/application/address.service.js';
import type { NewAddress } from '../../addresses/domain/address.js';
import { OtpService } from '../../otp/application/otp.service.js';
import { SessionService } from '../../sessions/application/session.service.js';
import type { ClientContext, SessionTokens } from '../../sessions/domain/audience.js';
import { UNIT_OF_WORK, type UnitOfWork } from '../../shared/application/unit-of-work.js';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { AppError } from '../../shared/domain/app-error.js';
import { normalizePhone } from '../../shared/domain/phone-number.js';
import { Inject } from '@nestjs/common';
import type { Customer } from '../domain/customer.js';
import { CustomerRepository } from './customer.repository.js';

const REGISTRATION_AUDIENCE = 'registration';

export type VerifyOtpResult =
  | { isNewUser: false; customer: Customer; tokens: SessionTokens }
  | { isNewUser: true; registrationToken: string; registrationExpiresIn: number };

export interface RegistrationInput {
  registrationToken: string;
  firstName: string;
  lastName: string;
  address: Omit<NewAddress, 'recipientName' | 'phone' | 'countryCode'> &
    Partial<Pick<NewAddress, 'recipientName' | 'phone'>>;
}

@Injectable()
export class CustomerAuthService {
  private readonly jwt = new JwtService();

  constructor(
    private readonly config: AppConfig,
    private readonly customers: CustomerRepository,
    private readonly otp: OtpService,
    private readonly sessions: SessionService,
    private readonly addresses: AddressService,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
  ) {}

  private normalize(phone: string): string {
    const normalized = normalizePhone(phone, this.config.get('DEFAULT_PHONE_COUNTRY'));
    if (!normalized) {
      throw new AppError('VALIDATION_FAILED', { details: [{ field: 'phone', rule: 'isPhone' }] });
    }
    return normalized;
  }

  async requestOtp(phone: string, context: ClientContext) {
    const normalized = this.normalize(phone);
    const existing = await this.customers.findByPhone(normalized);
    if (existing?.status === 'blocked') throw new AppError('ACCOUNT_BLOCKED');
    return this.otp.request(normalized, context);
  }

  async verifyOtp(phone: string, code: string, context: ClientContext): Promise<VerifyOtpResult> {
    const normalized = this.normalize(phone);
    const existing = await this.customers.findByPhone(normalized);
    if (existing?.status === 'blocked') throw new AppError('ACCOUNT_BLOCKED');

    await this.otp.verify(normalized, code);

    if (!existing) {
      const registrationExpiresIn = this.config.get('REGISTRATION_TOKEN_TTL_SECONDS');
      const registrationToken = await this.jwt.signAsync(
        { phone: normalized },
        {
          secret: this.config.get('REGISTRATION_JWT_SECRET'),
          algorithm: 'HS256',
          audience: REGISTRATION_AUDIENCE,
          expiresIn: registrationExpiresIn,
        },
      );
      return { isNewUser: true, registrationToken, registrationExpiresIn };
    }

    await this.customers.recordLogin(existing.id, new Date());
    return {
      isNewUser: false,
      customer: existing,
      tokens: await this.sessions.issue('customer', existing.id, context),
    };
  }

  async completeRegistration(
    input: RegistrationInput,
    context: ClientContext,
  ): Promise<{ customer: Customer; tokens: SessionTokens }> {
    let phone: string;
    try {
      const payload = await this.jwt.verifyAsync<{ phone: string }>(input.registrationToken, {
        secret: this.config.get('REGISTRATION_JWT_SECRET'),
        algorithms: ['HS256'],
        audience: REGISTRATION_AUDIENCE,
      });
      phone = payload.phone;
    } catch {
      throw new AppError('REGISTRATION_TOKEN_INVALID');
    }

    const customer = await this.unitOfWork.run(async () => {
      const created = await this.customers.create({
        phone,
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
      });
      const recipientPhone = input.address.phone
        ? this.normalize(input.address.phone)
        : phone;
      await this.addresses.create(created.id, {
        ...input.address,
        recipientName: input.address.recipientName?.trim() || `${created.firstName} ${created.lastName}`,
        phone: recipientPhone,
      });
      return created;
    });

    await this.customers.recordLogin(customer.id, new Date());
    return { customer, tokens: await this.sessions.issue('customer', customer.id, context) };
  }

  refresh(rawToken: string | undefined, context: ClientContext) {
    return this.sessions.refresh('customer', rawToken, context, async (id) => {
      const customer = await this.customers.findById(id);
      return customer?.status === 'active';
    });
  }

  logout(rawToken: string | undefined) {
    return this.sessions.revokeSession('customer', rawToken);
  }

  logoutAll(customerId: string) {
    return this.sessions.revokeAll('customer', customerId);
  }

  /** Loaded on every authenticated request, so a block applies immediately. */
  findById(id: string): Promise<Customer | null> {
    return this.customers.findById(id);
  }
}
