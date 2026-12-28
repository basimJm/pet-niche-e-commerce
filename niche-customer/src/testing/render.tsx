import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import type { Locale } from '@niche/core';
import { MOCK_PHONE } from '../mocks/fixtures-shop';
import { mutate, resetState } from '../mocks/state';
import { resetBrowserApi } from '../infrastructure/http';
import { AppProviders } from '../presentation/providers/AppProviders';

/** Fresh mock backend (the real gateways run against the stateful mock engine). */
export function resetBackend(signedIn = false): void {
  resetState();
  resetBrowserApi();
  if (signedIn) mutate((state) => void (state.currentPhone = MOCK_PHONE));
}

export function renderApp(ui: ReactElement, { locale = 'en', signedIn = false }: { locale?: Locale; signedIn?: boolean } = {}) {
  resetBackend(signedIn);
  return render(ui, { wrapper: ({ children }) => <AppProviders locale={locale}>{children}</AppProviders> });
}
