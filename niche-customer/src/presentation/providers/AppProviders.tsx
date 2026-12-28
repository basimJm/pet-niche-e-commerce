'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Locale } from '@niche/core';
import type { Services } from '../../application/ports';
import { errorMessage, isUnauthorized } from '../../application/errors';
import type { Cart, Profile } from '../../domain/types';
import { createBrowserServices } from '../../infrastructure/browser-services';
import { settings } from '../../infrastructure/settings';

export type ToastKind = 'success' | 'error' | 'info';
interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
}

export interface AuthValue {
  /** `left` is a deliberate sign-out: the page is already navigating away, so it must not bounce to the login page. */
  status: 'loading' | 'guest' | 'left' | 'authed';
  customer: Profile | null;
  signIn(customer: Profile): void;
  signOut(): Promise<void>;
  signOutAll(): Promise<void>;
  setCustomer(customer: Profile): void;
}

export interface CartValue {
  cart: Cart | null;
  status: 'idle' | 'loading' | 'ready' | 'error';
  /** True while a mutation is in flight, so controls can disable themselves. */
  busy: boolean;
  count: number;
  reload(): Promise<void>;
  add(productId: string, variantId: string, quantity: number): Promise<Cart>;
  setQuantity(variantId: string, quantity: number): Promise<Cart>;
  remove(variantId: string): Promise<Cart>;
  clear(): Promise<void>;
}

export interface WishlistValue {
  ids: ReadonlySet<string>;
  has(productId: string): boolean;
  toggle(productId: string): Promise<boolean>;
  forget(productId: string): void;
}

export interface NotificationsValue {
  unread: number;
  refresh(): Promise<void>;
  set(count: number): void;
}

interface Context {
  locale: Locale;
  services: Services;
  auth: AuthValue;
  cart: CartValue;
  wishlist: WishlistValue;
  notifications: NotificationsValue;
  toast(message: string, kind?: ToastKind): void;
}

const AppContext = createContext<Context | null>(null);

function useApp(): Context {
  const value = useContext(AppContext);
  if (!value) throw new Error('AppProviders is missing');
  return value;
}

export const useServices = () => useApp().services;
export const useLocale = () => useApp().locale;
export const useAuth = () => useApp().auth;
export const useCart = () => useApp().cart;
export const useWishlist = () => useApp().wishlist;
export const useNotifications = () => useApp().notifications;
export const useToast = () => useApp().toast;

export function AppProviders({ locale, services, children }: { locale: Locale; services?: Services; children: ReactNode }) {
  const resolved = useMemo(() => services ?? createBrowserServices(locale), [services, locale]);
  const [status, setStatus] = useState<AuthValue['status']>('loading');
  const [customer, setCustomerState] = useState<Profile | null>(null);
  const [cart, setCart] = useState<Cart | null>(null);
  const [cartStatus, setCartStatus] = useState<CartValue['status']>('idle');
  const [pending, setPending] = useState(0);
  const [wishIds, setWishIds] = useState<ReadonlySet<string>>(new Set());
  const [unread, setUnread] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextToast = useRef(0);

  const toast = useCallback((message: string, kind: ToastKind = 'success') => {
    const id = (nextToast.current += 1);
    setToasts((list) => [...list, { id, kind, message }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), settings.toastMs);
  }, []);

  const reset = useCallback((next: 'guest' | 'left' = 'guest') => {
    setCustomerState(null);
    setCart(null);
    setCartStatus('idle');
    setWishIds(new Set());
    setUnread(0);
    setStatus(next);
  }, []);

  const loadPrivate = useCallback(async () => {
    setCartStatus('loading');
    const [cartResult, wishResult, unreadResult] = await Promise.allSettled([resolved.cart.get(), resolved.wishlist.ids(), resolved.notifications.unreadCount()]);
    if (cartResult.status === 'fulfilled') {
      setCart(cartResult.value);
      setCartStatus('ready');
    } else setCartStatus('error');
    if (wishResult.status === 'fulfilled') setWishIds(new Set(wishResult.value));
    if (unreadResult.status === 'fulfilled') setUnread(unreadResult.value);
  }, [resolved]);

  useEffect(() => {
    let live = true;
    resolved.auth
      .restore()
      .then((profile) => {
        if (!live) return;
        if (profile) {
          setCustomerState(profile);
          setStatus('authed');
          void loadPrivate();
        } else setStatus('guest');
      })
      .catch(() => setStatus('guest'));
    return () => {
      live = false;
    };
  }, [resolved, loadPrivate]);

  const auth = useMemo<AuthValue>(
    () => ({
      status,
      customer,
      signIn(profile) {
        setCustomerState(profile);
        setStatus('authed');
        void loadPrivate();
      },
      async signOut() {
        try {
          await resolved.auth.logout();
        } finally {
          reset('left');
        }
      },
      async signOutAll() {
        try {
          await resolved.auth.logoutAll();
        } finally {
          reset('left');
        }
      },
      setCustomer: setCustomerState,
    }),
    [status, customer, resolved, loadPrivate, reset],
  );

  /** Every cart mutation ends by replacing the cart with the server's answer. */
  const mutateCart = useCallback(
    async (run: () => Promise<Cart>): Promise<Cart> => {
      setPending((n) => n + 1);
      try {
        const next = await run();
        setCart(next);
        setCartStatus('ready');
        return next;
      } catch (error) {
        if (isUnauthorized(error)) reset();
        throw error;
      } finally {
        setPending((n) => n - 1);
      }
    },
    [reset],
  );

  const cartValue = useMemo<CartValue>(
    () => ({
      cart,
      status: cartStatus,
      busy: pending > 0,
      count: cart?.itemCount ?? 0,
      async reload() {
        setCartStatus('loading');
        try {
          setCart(await resolved.cart.get());
          setCartStatus('ready');
        } catch (error) {
          if (isUnauthorized(error)) reset();
          else setCartStatus('error');
        }
      },
      add: (productId, variantId, quantity) => mutateCart(() => resolved.cart.add(productId, variantId, quantity)),
      setQuantity: (variantId, quantity) => mutateCart(() => resolved.cart.setQuantity(variantId, quantity)),
      remove: (variantId) => mutateCart(() => resolved.cart.remove(variantId)),
      async clear() {
        await mutateCart(async () => {
          await resolved.cart.clear();
          return resolved.cart.get();
        });
      },
    }),
    [cart, cartStatus, pending, resolved, mutateCart, reset],
  );

  const wishlist = useMemo<WishlistValue>(
    () => ({
      ids: wishIds,
      has: (id) => wishIds.has(id),
      async toggle(id) {
        const saved = wishIds.has(id);
        if (saved) await resolved.wishlist.remove(id);
        else await resolved.wishlist.add(id);
        setWishIds((current) => {
          const next = new Set(current);
          if (saved) next.delete(id);
          else next.add(id);
          return next;
        });
        return !saved;
      },
      forget: (id) =>
        setWishIds((current) => {
          const next = new Set(current);
          next.delete(id);
          return next;
        }),
    }),
    [wishIds, resolved],
  );

  const notifications = useMemo<NotificationsValue>(
    () => ({
      unread,
      async refresh() {
        try {
          setUnread(await resolved.notifications.unreadCount());
        } catch {
          // The badge is decoration: a failure keeps the previous number.
        }
      },
      set: setUnread,
    }),
    [unread, resolved],
  );

  const value = useMemo<Context>(() => ({ locale, services: resolved, auth, cart: cartValue, wishlist, notifications, toast }), [locale, resolved, auth, cartValue, wishlist, notifications, toast]);

  return (
    <AppContext.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <p key={t.id} className="toast" data-kind={t.kind}>
            {t.message}
          </p>
        ))}
      </div>
    </AppContext.Provider>
  );
}

/** Runs an async action and reports a failure as an error toast. Returns the result or undefined. */
export function useAction() {
  const { locale, toast } = useApp();
  return useCallback(
    async <T,>(run: () => Promise<T>, success?: string): Promise<T | undefined> => {
      try {
        const result = await run();
        if (success) toast(success, 'success');
        return result;
      } catch (error) {
        toast(errorMessage(locale, error), 'error');
        return undefined;
      }
    },
    [locale, toast],
  );
}
