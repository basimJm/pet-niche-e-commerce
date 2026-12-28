'use client';
import { useCallback, useEffect, useState } from 'react';

export type AsyncState<T> = { status: 'loading'; data: T | undefined; error: undefined } | { status: 'ready'; data: T; error: undefined } | { status: 'error'; data: T | undefined; error: unknown };

/** Runs `load` on mount and whenever `deps` change; keeps the previous data while reloading. */
export function useAsync<T>(load: () => Promise<T>, deps: readonly unknown[]): AsyncState<T> & { reload: () => void } {
  const [state, setState] = useState<AsyncState<T>>({ status: 'loading', data: undefined, error: undefined });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setState((prev) => ({ status: 'loading', data: prev.data, error: undefined }));
    load().then(
      (data) => live && setState({ status: 'ready', data, error: undefined }),
      (error: unknown) => live && setState((prev) => ({ status: 'error', data: prev.data, error })),
    );
    return () => {
      live = false;
    };
    // `load` is recreated every render; the caller lists what really changes it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  return { ...state, reload };
}
