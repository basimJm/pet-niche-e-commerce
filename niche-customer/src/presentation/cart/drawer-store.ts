import { useSyncExternalStore } from 'react';

/** Open state of the cart drawer, shared by the header, the product page and the drawer itself without a provider. */
let open = false;
const listeners = new Set<() => void>();

const set = (next: boolean) => {
  if (open === next) return;
  open = next;
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

const show = () => set(true);
const hide = () => set(false);

export const useCartDrawer = () => ({
  open: useSyncExternalStore(subscribe, () => open, () => false),
  show,
  hide,
});
