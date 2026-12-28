import { failure, ok, route, type MockRoute } from '@niche/api-client/mocks';
import { areas, cities, MOCK_OTP, MOCK_PHONE } from '../fixtures-shop';
import { ACCESS_TOKEN, authed, created, currentCustomer, validation, type S } from '../helpers';
import { mutate } from '../state';

/** Accepts 0791234567, 791234567, +962791234567 and 00962791234567 like the backend. */
export function normalizePhone(input: unknown): string | null {
  const digits = String(input ?? '').replace(/[\s-]/g, '').replace(/^\+/, '').replace(/^00/, '');
  const match = /^(?:962|0)?(7\d{8})$/.exec(digits);
  return match ? `+962${match[1]}` : null;
}

const tokens = (customer: S['CustomerProfile']) => ({ accessToken: ACCESS_TOKEN, tokenType: 'Bearer', expiresIn: 900, customer });

type AddressBody = Partial<Record<'cityId' | 'areaId' | 'street' | 'label' | 'recipientName' | 'phone' | 'building' | 'apartment' | 'deliveryNotes', string>> & { isDefault?: boolean };

/** Shared by registration and the address endpoints. Returns a failure response or null. */
export function checkAddress(body: AddressBody, partial = false): Response | null {
  for (const field of ['cityId', 'areaId', 'street'] as const) {
    if (!partial && !body[field]?.trim()) return validation(field, `${field} is required.`);
  }
  if (body.cityId !== undefined || body.areaId !== undefined) {
    const area = areas.find((a) => a.id === body.areaId);
    if (!cities.some((c) => c.id === body.cityId) || !area || area.cityId !== body.cityId) {
      return failure(422, 'LOCATION_INVALID', 'The selected city or area is not valid.');
    }
  }
  return null;
}

export const authRoutes = (): MockRoute[] => [
  route('POST', '/customer/auth/otp/request', async ({ body }) => {
    const phone = normalizePhone(((await body()) as { phone?: string } | null)?.phone);
    if (!phone) return validation('phone', 'Enter a valid Jordanian mobile number.');
    if (phone.endsWith('0000')) return failure(429, 'OTP_HOURLY_LIMIT_REACHED', 'Too many codes requested. Try again later.');
    return ok({ resendAfterSeconds: 60, expiresInSeconds: 300 });
  }),
  route('POST', '/customer/auth/otp/verify', async ({ body }) => {
    const input = (await body()) as { phone?: string; code?: string } | null;
    const phone = normalizePhone(input?.phone);
    if (!phone || !input?.code) return validation(phone ? 'code' : 'phone');
    if (input.code !== MOCK_OTP) return failure(400, 'OTP_INVALID', 'The code is wrong. 4 attempts left.');
    const customer = mutate((state) => {
      const known = state.customers[phone];
      if (known) state.currentPhone = phone;
      return known;
    });
    return customer ? ok({ isNewUser: false, ...tokens(customer) }) : ok({ isNewUser: true, registrationToken: `mock-registration-${phone}`, registrationExpiresIn: 900 });
  }),
  route('POST', '/customer/auth/register/complete', async ({ body }) => {
    const input = (await body()) as { registrationToken?: string; firstName?: string; lastName?: string; address?: AddressBody } | null;
    const phone = input?.registrationToken?.startsWith('mock-registration-') ? input.registrationToken.slice('mock-registration-'.length) : null;
    if (!phone) return failure(400, 'REGISTRATION_TOKEN_INVALID', 'The registration expired. Verify your phone again.');
    if (!input?.firstName?.trim()) return validation('firstName', 'First name is required.');
    if (!input.lastName?.trim()) return validation('lastName', 'Last name is required.');
    const addressFailure = checkAddress(input.address ?? {});
    if (addressFailure) return addressFailure;
    const address = input.address as Required<Pick<AddressBody, 'cityId' | 'areaId' | 'street'>> & AddressBody;
    const customer = mutate((state) => {
      if (state.customers[phone]) return null;
      const profile = { id: `mock-customer-${Object.keys(state.customers).length + 1}`, phone, firstName: input.firstName as string, lastName: input.lastName as string, createdAt: new Date().toISOString() };
      state.customers[phone] = profile;
      state.currentPhone = phone;
      state.cart = [];
      state.wishlist = [];
      state.orders = [];
      state.notifications = [];
      state.reviews = [];
      state.addresses = [{ id: `mock-address-${state.counter++}`, label: address.label ?? null, recipientName: address.recipientName ?? `${profile.firstName} ${profile.lastName}`, phone: address.phone ?? phone, countryCode: 'JO', cityId: address.cityId, areaId: address.areaId, street: address.street, building: address.building ?? null, apartment: address.apartment ?? null, deliveryNotes: address.deliveryNotes ?? null, isDefault: true, createdAt: new Date().toISOString() }];
      return profile;
    });
    return customer ? created(tokens(customer)) : failure(409, 'PHONE_ALREADY_REGISTERED', 'An account already exists for this phone.');
  }),
  route('POST', '/customer/auth/refresh', () => {
    const phone = mutate((state) => state.currentPhone);
    return phone ? ok({ accessToken: ACCESS_TOKEN, tokenType: 'Bearer', expiresIn: 900 }) : failure(401, 'INVALID_REFRESH_TOKEN', 'Please sign in again.');
  }),
  route('POST', '/customer/auth/logout', () => {
    mutate((state) => {
      state.currentPhone = null;
    });
    return ok({ loggedOut: true });
  }),
  route('POST', '/customer/auth/logout-all', authed(() => {
    mutate((state) => {
      state.currentPhone = null;
    });
    return ok({ loggedOut: true });
  })),
  route('GET', '/customer/me', authed(() => ok(currentCustomer()))),
  route('PATCH', '/customer/me', authed(async ({ body }) => {
    const input = ((await body()) ?? {}) as { firstName?: string; lastName?: string };
    if (input.firstName !== undefined && !input.firstName.trim()) return validation('firstName', 'First name is required.');
    if (input.lastName !== undefined && !input.lastName.trim()) return validation('lastName', 'Last name is required.');
    return ok(
      mutate((state) => {
        const customer = state.customers[state.currentPhone as string] as S['CustomerProfile'];
        Object.assign(customer, input.firstName ? { firstName: input.firstName.trim() } : {}, input.lastName ? { lastName: input.lastName.trim() } : {});
        return customer;
      }),
    );
  })),
];

export { MOCK_PHONE };
