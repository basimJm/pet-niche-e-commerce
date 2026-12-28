/** Keeps the access token in memory only (never localStorage) and shares one refresh between concurrent callers. */
export interface Session {
  getToken(): string | null;
  setToken(token: string | null): void;
  /** Resolves to the new token, or null when the user must sign in again. */
  refresh(): Promise<string | null>;
}

export function createSession(refreshToken: () => Promise<string | null>): Session {
  let token: string | null = null;
  let inFlight: Promise<string | null> | null = null;

  return {
    getToken: () => token,
    setToken: (value) => {
      token = value;
    },
    refresh() {
      inFlight ??= refreshToken()
        .then((next) => {
          token = next;
          return next;
        })
        .catch(() => {
          token = null;
          return null;
        })
        .finally(() => {
          inFlight = null;
        });
      return inFlight;
    },
  };
}
