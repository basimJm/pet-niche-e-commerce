import { describe, expect, it } from 'vitest';
import { redisConnectionFromUrl } from './redis-connection.js';

describe('redisConnectionFromUrl', () => {
  it('reads host, port and database', () => {
    expect(redisConnectionFromUrl('redis://127.0.0.1:6380/15')).toMatchObject({ host: '127.0.0.1', port: 6380, db: 15 });
  });
  it('reads credentials and enables TLS for rediss', () => {
    // secret-scan:allow fixture, not a real credential
    expect(redisConnectionFromUrl('rediss://user:p%40ss@cache.test')).toMatchObject({
      host: 'cache.test',
      port: 6379,
      db: 0,
      username: 'user',
      password: 'p@ss',
      tls: {},
    });
  });
});
