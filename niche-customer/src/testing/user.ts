import { act, fireEvent } from '@testing-library/react';

/** Minimal user actions on top of fireEvent, each wrapped so React state updates settle. */
export const user = {
  click: (element: Element) => act(async () => void fireEvent.click(element)),
  type: (element: Element, value: string) => act(async () => void fireEvent.change(element, { target: { value } })),
  submit: (element: Element) => act(async () => void fireEvent.submit(element)),
  key: (element: Element, key: string) => act(async () => void fireEvent.keyDown(element, { key })),
};

/** Lets pending mock requests (session restore, first loads) finish. */
export const flush = (ms = 60) => act(async () => void (await new Promise((resolve) => setTimeout(resolve, ms))));
