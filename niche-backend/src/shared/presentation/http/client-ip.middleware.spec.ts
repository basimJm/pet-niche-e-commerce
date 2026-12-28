import express from 'express';
import request from 'supertest';
import { clientIpMiddleware } from './client-ip.middleware.js';

/** supertest connects from 127.0.0.1, so "the proxy" is that address. */
function app(mode: 'none' | 'cloudflare', cidrs: string[], trustProxy: boolean | number = false) {
  const server = express();
  server.set('trust proxy', trustProxy);
  server.use(clientIpMiddleware(mode, cidrs));
  server.get('/ip', (req, res) => void res.json({ ip: req.ip }));
  return server;
}
const ipOf = async (server: express.Express, headers: Record<string, string>) => {
  const res = await request(server).get('/ip').set(headers);
  return (res.body as { ip: string }).ip.replace('::ffff:', '');
};

describe('client IP', () => {
  it('ignores X-Forwarded-For and CF-Connecting-IP by default', async () => {
    expect(await ipOf(app('none', []), { 'X-Forwarded-For': '9.9.9.9', 'CF-Connecting-IP': '8.8.8.8' })).toBe('127.0.0.1');
  });

  it('ignores CF-Connecting-IP unless cloudflare mode is on', async () => {
    expect(await ipOf(app('none', ['127.0.0.1/32']), { 'CF-Connecting-IP': '8.8.8.8' })).toBe('127.0.0.1');
  });

  it('uses CF-Connecting-IP in cloudflare mode when the connection comes from a trusted address', async () => {
    expect(await ipOf(app('cloudflare', ['10.0.0.0/8', '127.0.0.0/8']), { 'CF-Connecting-IP': '8.8.8.8' })).toBe('8.8.8.8');
    expect(await ipOf(app('cloudflare', ['127.0.0.1']), { 'CF-Connecting-IP': '2606:4700::1' })).toBe('2606:4700::1');
  });

  it('ignores CF-Connecting-IP from an untrusted connection or when it is not an IP', async () => {
    expect(await ipOf(app('cloudflare', ['10.0.0.0/8']), { 'CF-Connecting-IP': '8.8.8.8' })).toBe('127.0.0.1');
    expect(await ipOf(app('cloudflare', ['127.0.0.1']), { 'CF-Connecting-IP': 'not-an-ip' })).toBe('127.0.0.1');
    expect(await ipOf(app('cloudflare', ['127.0.0.1']), {})).toBe('127.0.0.1');
  });

  it('with TRUST_PROXY=1 uses the address the trusted proxy appended, not what the client claimed', async () => {
    // The client sent "6.6.6.6"; the (one) trusted proxy appended the real peer, so the last entry is used.
    expect(await ipOf(app('none', [], 1), { 'X-Forwarded-For': '6.6.6.6, 7.7.7.7' })).toBe('7.7.7.7');
    expect(await ipOf(app('none', [], 0), { 'X-Forwarded-For': '6.6.6.6, 7.7.7.7' })).toBe('127.0.0.1');
  });
});
