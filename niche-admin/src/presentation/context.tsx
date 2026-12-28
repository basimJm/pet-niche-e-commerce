'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { formatDate, formatMoney, formatNumber, type Locale } from '@niche/core';
import type { AdminComponents } from '@niche/api-client';
import { translate, type MessageKey } from '@/i18n';
import type { AdminGateway, AuthGateway } from '../application/ports';
import { adminGateway, authGateway, setApiLocale } from '../infrastructure/api';
import { config, ui } from '../infrastructure/config';

type Admin = AdminComponents['schemas']['AdminAuthProfile'];

export interface LocaleApi {
  locale: Locale;
  t: (key: MessageKey, params?: Record<string, string | number>) => string;
  money: (fils: number) => string;
  date: (iso: string, withTime?: boolean) => string;
  number: (value: number) => string;
  /** Picks the text for the current language from an `{ ar, en }` pair. */
  text: (value: { ar: string; en: string } | null | undefined) => string;
  href: (path: string) => string;
}

const LocaleContext = createContext<LocaleApi | null>(null);
const GatewayContext = createContext<AdminGateway | null>(null);

function need<T>(value: T | null, name: string): T {
  if (value === null) throw new Error(`${name} is missing: wrap the screen in AppProviders`);
  return value;
}

export const useLocale = (): LocaleApi => need(useContext(LocaleContext), 'LocaleContext');
export const useGateway = (): AdminGateway => need(useContext(GatewayContext), 'GatewayContext');

export interface Toast {
  id: number;
  kind: 'success' | 'error';
  message: string;
}
interface ToastApi {
  success: (message: string) => void;
  error: (message: string) => void;
}
const ToastContext = createContext<ToastApi | null>(null);
export const useToast = (): ToastApi => need(useContext(ToastContext), 'ToastContext');

type AuthStatus = 'loading' | 'authenticated' | 'anonymous';
export interface AuthApi {
  status: AuthStatus;
  admin: Admin | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}
const AuthContext = createContext<AuthApi | null>(null);
export const useAuth = (): AuthApi => need(useContext(AuthContext), 'AuthContext');

function ToastRegion({ toasts, dismiss, label, close }: { toasts: Toast[]; dismiss: (id: number) => void; label: string; close: string }) {
  return (
    <div className="toasts" role="region" aria-label={label}>
      {toasts.map((toast) => (
        <div key={toast.id} className="toast" data-kind={toast.kind} role={toast.kind === 'error' ? 'alert' : 'status'}>
          <span>{toast.message}</span>
          <button type="button" aria-label={close} onClick={() => dismiss(toast.id)}>
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

function ToastProvider({ children, label, close }: { children: ReactNode; label: string; close: string }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((toast) => toast.id !== id)), []);
  const push = useCallback(
    (kind: Toast['kind'], message: string) => {
      const id = Date.now() + Math.random();
      setToasts((all) => [...all, { id, kind, message }]);
      setTimeout(() => dismiss(id), ui.toastMs);
    },
    [dismiss],
  );
  const api = useMemo<ToastApi>(() => ({ success: (message) => push('success', message), error: (message) => push('error', message) }), [push]);
  return (
    <ToastContext.Provider value={api}>
      {children}
      <ToastRegion toasts={toasts} dismiss={dismiss} label={label} close={close} />
    </ToastContext.Provider>
  );
}

function AuthProvider({ auth, children }: { auth: AuthGateway; children: ReactNode }) {
  const [state, setState] = useState<{ status: AuthStatus; admin: Admin | null }>({ status: 'loading', admin: null });
  useEffect(() => {
    let live = true;
    auth.restore().then(
      (admin) => live && setState(admin ? { status: 'authenticated', admin } : { status: 'anonymous', admin: null }),
      () => live && setState({ status: 'anonymous', admin: null }),
    );
    return () => {
      live = false;
    };
  }, [auth]);
  const api = useMemo<AuthApi>(
    () => ({
      ...state,
      login: async (email, password) => setState({ status: 'authenticated', admin: await auth.login(email, password) }),
      logout: async () => {
        await auth.logout().catch(() => undefined);
        setState({ status: 'anonymous', admin: null });
      },
    }),
    [auth, state],
  );
  return <AuthContext.Provider value={api}>{children}</AuthContext.Provider>;
}

/** The composition root of the admin UI: language helpers, gateway, session and toasts for everything below. */
export function AppProviders({ locale, gateway = adminGateway, auth = authGateway, children }: { locale: Locale; gateway?: AdminGateway; auth?: AuthGateway; children: ReactNode }) {
  setApiLocale(locale);
  const api = useMemo<LocaleApi>(
    () => ({
      locale,
      t: (key, params) => translate(locale, key, params),
      money: (fils) => formatMoney(fils, locale, { currency: config.currency, fractionDigits: config.currencyFractionDigits }),
      date: (iso, withTime = false) => formatDate(iso, locale, config.timeZone, withTime),
      number: (value) => formatNumber(value, locale),
      text: (value) => (value ? value[locale] : ''),
      href: (path) => `/${locale}${path}`,
    }),
    [locale],
  );
  return (
    <LocaleContext.Provider value={api}>
      <GatewayContext.Provider value={gateway}>
        <AuthProvider auth={auth}>
          <ToastProvider label={api.t('admin.common.notifications')} close={api.t('admin.common.close')}>
            {children}
          </ToastProvider>
        </AuthProvider>
      </GatewayContext.Provider>
    </LocaleContext.Provider>
  );
}
