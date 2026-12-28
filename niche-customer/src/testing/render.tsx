import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { ApiError, type Locale } from '@niche/core';
import { MOCK_PHONE } from '../mocks/fixtures-shop';
import { mutate, resetState } from '../mocks/state';
import { resetBrowserApi } from '../infrastructure/http';
import type { Services } from '../application/ports';
import { createBrowserServices } from '../infrastructure/browser-services';
import { AppProviders } from '../presentation/providers/AppProviders';

/** Fresh mock backend (the real gateways run against the stateful mock engine). */
export function resetBackend(signedIn = false): void {
  resetState();
  resetBrowserApi();
  if (signedIn) mutate((state) => void (state.currentPhone = MOCK_PHONE));
}

export type Overrides = { [K in keyof Services]?: Partial<Services[K]> };

/** A gateway method that fails like the API does. */
export const failWith = (code: string, status = 422) => async (): Promise<never> => {
  throw new ApiError(code, 'failed', status, [], undefined);
};

interface Options {
  locale?: Locale;
  signedIn?: boolean;
  /** Replaces single gateway methods, to reach failure paths the mock backend cannot produce on demand. */
  overrides?: Overrides;
}

export function renderApp(ui: ReactElement, { locale = 'en', signedIn = false, overrides = {} }: Options = {}) {
  resetBackend(signedIn);
  const real = createBrowserServices(locale);
  const services = Object.fromEntries(Object.entries(real).map(([key, gateway]) => [key, { ...gateway, ...overrides[key as keyof Services] }])) as unknown as Services;
  return render(ui, { wrapper: ({ children }) => <AppProviders locale={locale} services={services}>{children}</AppProviders> });
}
