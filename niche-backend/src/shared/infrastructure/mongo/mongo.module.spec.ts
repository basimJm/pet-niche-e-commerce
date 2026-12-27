import type { Connection } from 'mongoose';
import { MongoReplicaSetCheck } from './mongo.module.js';

const connection = (hello: Record<string, unknown>) =>
  ({ db: { admin: () => ({ command: async () => hello }) } }) as unknown as Connection;
const config = (require: boolean) => ({ get: () => require }) as never;

describe('MongoReplicaSetCheck', () => {
  it('refuses to boot on a standalone server when a replica set is required', async () => {
    const check = new MongoReplicaSetCheck(connection({}), config(true));
    await expect(check.onApplicationBootstrap()).rejects.toThrow(/replica set/);
  });

  it('boots on a replica set, and tolerates standalone only when explicitly allowed', async () => {
    await expect(
      new MongoReplicaSetCheck(connection({ setName: 'rs0' }), config(true)).onApplicationBootstrap(),
    ).resolves.toBeUndefined();
    await expect(
      new MongoReplicaSetCheck(connection({}), config(false)).onApplicationBootstrap(),
    ).resolves.toBeUndefined();
  });
});
