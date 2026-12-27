import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { ClientSession, Connection } from 'mongoose';
import type { UnitOfWork } from '../../application/unit-of-work.js';

const sessions = new AsyncLocalStorage<ClientSession>();

/**
 * Session of the transaction in progress, if any. Repositories pass it as
 * `{ session: currentSession() }` so they join the transaction without
 * the use case threading it through every call.
 */
export function currentSession(): ClientSession | undefined {
  return sessions.getStore();
}

@Injectable()
export class MongoUnitOfWork implements UnitOfWork {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  async run<T>(work: () => Promise<T>): Promise<T> {
    const existing = sessions.getStore();
    if (existing) return work();
    const session = await this.connection.startSession();
    try {
      // withTransaction retries on transient errors, so `work` must be safe to re-run.
      return await session.withTransaction(() => sessions.run(session, work));
    } finally {
      await session.endSession();
    }
  }
}
