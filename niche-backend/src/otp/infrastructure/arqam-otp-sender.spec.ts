import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { AppError } from '../../shared/domain/app-error.js';
import { fakeConfig } from '../../test-support/fake-config.js';
import { ArqamOtpSender } from './arqam-otp-sender.js';

let server: Server | undefined;
afterEach(() => new Promise<void>((done) => (server ? server.close(() => done()) : done())));

async function start(status: number, body: unknown, seen: Array<{ headers: Record<string, unknown>; body: string }>) {
  server = createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      seen.push({ headers: req.headers, body: raw });
      res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    });
  });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', r));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
}

const sender = (baseUrl: string, extra: Record<string, string> = {}) =>
  new ArqamOtpSender(fakeConfig({ ARQAM_BASE_URL: baseUrl, ARQAM_API_KEY: 'secret-key', ...extra }));

describe('ArqamOtpSender', () => {
  it('posts our own code with the API key header', async () => {
    const seen: Array<{ headers: Record<string, unknown>; body: string }> = [];
    const url = await start(200, { success: true, messageId: 'm1', status: 'sent', cost: 1 }, seen);
    await sender(url).send('+962791234567', '123456', { ip: '5.5.5.5' });
    expect(seen).toHaveLength(1);
    expect(seen[0]!.headers['x-api-key']).toBe('secret-key');
    expect(JSON.parse(seen[0]!.body)).toEqual({ phoneNumber: '+962791234567', otpCode: '123456', ipAddress: '5.5.5.5' });
  });

  it('maps INVALID_PHONE to a validation error on the phone field', async () => {
    const url = await start(400, { success: false, errorCode: 'INVALID_PHONE', errorMessage: 'x' }, []);
    const error = (await sender(url).send('+1', '123456', {}).catch((e: AppError) => e)) as AppError;
    expect(error.code).toBe('VALIDATION_FAILED');
    expect(error.details[0]).toMatchObject({ field: 'phone', rule: 'isPhone' });
  });

  it.each([[402, 'INSUFFICIENT_CREDITS'], [429, 'RATE_LIMIT_PHONE'], [500, 'INTERNAL']])(
    'maps provider status %s (%s) to OTP_DELIVERY_FAILED without retrying',
    async (status, errorCode) => {
      const seen: Array<{ headers: Record<string, unknown>; body: string }> = [];
      const url = await start(status, { success: false, errorCode }, seen);
      const error = (await sender(url).send('+962791234567', '123456', {}).catch((e: AppError) => e)) as AppError;
      expect(error.code).toBe('OTP_DELIVERY_FAILED');
      expect(seen).toHaveLength(1);
    },
  );

  it('retries only connection failures, then fails with OTP_DELIVERY_FAILED', async () => {
    // Nothing listens on this port, so every attempt fails before connecting.
    const error = (await sender('http://127.0.0.1:1/api', { ARQAM_CONNECT_RETRIES: '2' })
      .send('+962791234567', '123456', {})
      .catch((e: AppError) => e)) as AppError;
    expect(error.code).toBe('OTP_DELIVERY_FAILED');
  });

  it('does not retry a timeout, because the message may already be sent', async () => {
    let hits = 0;
    server = createServer(() => { hits++; });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', r));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
    const error = (await sender(url, { ARQAM_TIMEOUT_MS: '200', ARQAM_CONNECT_RETRIES: '3' })
      .send('+962791234567', '123456', {})
      .catch((e: AppError) => e)) as AppError;
    expect(error.code).toBe('OTP_DELIVERY_FAILED');
    expect(hits).toBe(1);
    server.closeAllConnections();
  });
});
