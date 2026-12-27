/** Port: the few key/value primitives OTP rules need (Redis in production). */
export abstract class OtpStore {
  abstract get(key: string): Promise<string | null>;
  abstract set(key: string, value: string, ttlSeconds: number): Promise<void>;
  /** Returns false when the key already exists. */
  abstract setIfAbsent(key: string, value: string, ttlSeconds: number): Promise<boolean>;
  /** Increments and returns the new count; the TTL starts on the first increment. */
  abstract incr(key: string, ttlSeconds: number): Promise<number>;
  abstract decr(key: string): Promise<void>;
  /** Returns true only for the caller that actually removed the key (atomic single use). */
  abstract del(key: string): Promise<boolean>;
  /** Remaining seconds, or 0 when the key is missing. */
  abstract ttl(key: string): Promise<number>;
}
