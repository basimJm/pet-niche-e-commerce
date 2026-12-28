import { render, type RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';
import type { Locale } from '@niche/core';
import type { AdminGateway, AuthGateway } from '../application/ports';
import { authGateway, resetMock, session } from '../infrastructure/api';
import { AppProviders } from '../presentation/context';

export interface RenderOptions {
  locale?: Locale;
  scenario?: 'ok' | 'empty' | 'error' | 'slow';
  /** Skip the sign-in (login and guard tests). */
  anonymous?: boolean;
  gateway?: AdminGateway;
  auth?: AuthGateway;
}

/** Renders a screen inside the real providers against the in-memory mock backend, signed in unless told otherwise. */
export async function renderApp(ui: ReactElement, { locale = 'en', scenario = 'ok', anonymous = false, gateway, auth }: RenderOptions = {}): Promise<RenderResult> {
  document.cookie = 'admin_rt=; path=/; max-age=0';
  session.setToken(null);
  document.cookie = 'niche-mock-scenario=ok; path=/';
  resetMock();
  if (!anonymous) await authGateway.login('owner@example.test', 'mock-password');
  document.cookie = `niche-mock-scenario=${scenario}; path=/`;
  resetMock();
  const view = render(
    <AppProviders locale={locale} gateway={gateway ?? undefined} auth={auth ?? undefined}>
      {ui}
    </AppProviders>,
  );
  return view;
}
