let pending = 0;

/** Registers a promise as in-flight work until it settles. */
export function trackRequest<T>(promise: Promise<T>): Promise<T> {
  pending += 1;
  const done = () => void (pending -= 1);
  promise.then(done, done);
  return promise;
}

export const pendingRequests = () => pending;
