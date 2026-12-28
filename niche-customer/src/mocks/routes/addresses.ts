import { failure, ok, route, type MockRoute } from '@niche/api-client/mocks';
import { ADDRESS_LIMIT } from '../fixtures-shop';
import { authed, created, currentCustomer, notFound, type S } from '../helpers';
import { getState, mutate } from '../state';
import { checkAddress } from './auth';

type Body = Partial<S['CustomerAddress']> & { isDefault?: boolean };
const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);

export const addressRoutes = (): MockRoute[] => [
  route('GET', '/customer/addresses', authed(() => ok([...getState().addresses].sort((a, b) => Number(b.isDefault) - Number(a.isDefault))))),
  route('GET', '/customer/addresses/:id', authed(({ params }) => {
    const found = getState().addresses.find((a) => a.id === params.id);
    return found ? ok(found) : notFound('Address');
  })),
  route('POST', '/customer/addresses', authed(async ({ body }) => {
    const input = ((await body()) ?? {}) as Body;
    const invalid = checkAddress(input as Parameters<typeof checkAddress>[0]);
    if (invalid) return invalid;
    if (getState().addresses.length >= ADDRESS_LIMIT) return failure(422, 'ADDRESS_LIMIT_REACHED', 'You reached the maximum number of addresses.');
    const customer = currentCustomer();
    return created(
      mutate((state) => {
        const first = state.addresses.length === 0;
        if (input.isDefault && !first) for (const a of state.addresses) a.isDefault = false;
        const address: S['CustomerAddress'] = {
          id: `mock-address-${state.counter++}`, label: text(input.label), recipientName: text(input.recipientName) ?? `${customer.firstName} ${customer.lastName}`, phone: text(input.phone) ?? customer.phone,
          countryCode: 'JO', cityId: input.cityId as string, areaId: input.areaId as string, street: input.street as string, building: text(input.building), apartment: text(input.apartment),
          deliveryNotes: text(input.deliveryNotes), isDefault: first || input.isDefault === true, createdAt: new Date().toISOString(),
        };
        state.addresses.push(address);
        return address;
      }),
    );
  })),
  route('PATCH', '/customer/addresses/:id', authed(async ({ params, body }) => {
    const input = ((await body()) ?? {}) as Body;
    if (!getState().addresses.some((a) => a.id === params.id)) return notFound('Address');
    const current = getState().addresses.find((a) => a.id === params.id) as S['CustomerAddress'];
    const invalid = checkAddress({ cityId: input.cityId ?? current.cityId, areaId: input.areaId ?? current.areaId } as Parameters<typeof checkAddress>[0], true);
    if (invalid) return invalid;
    if (input.street !== undefined && !text(input.street)) return failure(422, 'VALIDATION_FAILED', 'Some of the submitted data is not valid.', [{ field: 'street', rule: 'required', message: 'Street is required.' }]);
    return ok(
      mutate((state) => {
        const address = state.addresses.find((a) => a.id === params.id) as S['CustomerAddress'];
        if (input.isDefault) for (const a of state.addresses) a.isDefault = false;
        for (const key of ['label', 'recipientName', 'phone', 'street', 'building', 'apartment', 'deliveryNotes'] as const) {
          if (input[key] !== undefined) (address[key] as string | null) = text(input[key]) ?? (key === 'street' || key === 'recipientName' || key === 'phone' ? address[key] : null);
        }
        Object.assign(address, input.cityId ? { cityId: input.cityId } : {}, input.areaId ? { areaId: input.areaId } : {}, input.isDefault ? { isDefault: true } : {});
        return address;
      }),
    );
  })),
  route('POST', '/customer/addresses/:id/default', authed(({ params }) => {
    if (!getState().addresses.some((a) => a.id === params.id)) return notFound('Address');
    return ok(
      mutate((state) => {
        for (const a of state.addresses) a.isDefault = a.id === params.id;
        return state.addresses.find((a) => a.id === params.id);
      }),
    );
  })),
  route('DELETE', '/customer/addresses/:id', authed(({ params }) => {
    if (!getState().addresses.some((a) => a.id === params.id)) return notFound('Address');
    mutate((state) => {
      const wasDefault = state.addresses.find((a) => a.id === params.id)?.isDefault;
      state.addresses = state.addresses.filter((a) => a.id !== params.id);
      const newest = [...state.addresses].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      if (wasDefault && newest) newest.isDefault = true;
    });
    return ok({ deleted: true });
  })),
];
