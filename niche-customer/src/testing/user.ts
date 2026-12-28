import { act, fireEvent } from '@testing-library/react';
import { pendingRequests } from './pending';

/** Minimal user actions on top of fireEvent, each wrapped so React state updates settle. */
export const user = {
  click: (element: Element) => act(async () => void fireEvent.click(element)),
  type: (element: Element, value: string) => act(async () => void fireEvent.change(element, { target: { value } })),
  submit: (element: Element) => act(async () => void fireEvent.submit(element)),
  key: (element: Element, key: string) => act(async () => void fireEvent.keyDown(element, { key })),
};

const IDLE_TICKS = 3;
const GIVE_UP_MS = 10_000;

/**
 * Waits until the mock backend has no request in flight and nothing new started for a few ticks, so the
 * assertion that follows sees the settled screen however slow the machine is. `minMs` covers timers such as debounces.
 */
export const flush = (minMs = 0, giveUpMs = GIVE_UP_MS) =>
  act(async () => {
    const started = Date.now();
    let idle = 0;
    while (idle < IDLE_TICKS || Date.now() - started < minMs) {
      if (Date.now() - started > giveUpMs) throw new Error(`flush: requests still pending after ${giveUpMs} ms`);
      await new Promise((resolve) => setTimeout(resolve, 0));
      idle = pendingRequests() === 0 ? idle + 1 : 0;
    }
  });
