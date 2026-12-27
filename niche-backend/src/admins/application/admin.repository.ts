import type { Admin } from '../domain/admin.js';

export abstract class AdminRepository {
  abstract findById(id: string): Promise<Admin | null>;
  abstract findByEmail(email: string): Promise<Admin | null>;
  abstract create(data: { email: string; name: string; passwordHash: string }): Promise<Admin>;
  abstract recordLogin(id: string, at: Date): Promise<void>;
}

/** Port: failed-login counters with an expiring window. */
export abstract class LoginAttemptStore {
  abstract failures(key: string): Promise<number>;
  /** Records a failure and returns the new count; the window starts at the first failure. */
  abstract recordFailure(key: string, windowSeconds: number): Promise<number>;
  abstract reset(key: string): Promise<void>;
  abstract ttl(key: string): Promise<number>;
}
