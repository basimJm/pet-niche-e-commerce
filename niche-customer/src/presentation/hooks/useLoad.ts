'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type LoadState<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error'; error: unknown };

/** Loads data in the browser. `reload` refetches without clearing what is shown; `set` applies the answer of a mutation. */
export function useLoad<T>(load: () => Promise<T>, deps: readonly unknown[]) {
  const [state, setState] = useState<LoadState<T>>({ status: 'loading' });
  const loader = useRef(load);
  loader.current = load;
  const run = useCallback(async (initial: boolean) => {
    if (initial) setState({ status: 'loading' });
    try {
      setState({ status: 'ready', data: await loader.current() });
    } catch (error) {
      setState({ status: 'error', error });
    }
  }, []);

  useEffect(() => {
    void run(true);
    // `deps` is the caller's list of reasons to start over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, ...deps]);

  return {
    state,
    reload: () => run(false),
    retry: () => run(true),
    set: (data: T) => setState({ status: 'ready', data }),
  };
}
