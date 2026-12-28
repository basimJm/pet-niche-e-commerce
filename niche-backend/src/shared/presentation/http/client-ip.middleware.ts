import { BlockList, isIP } from 'node:net';
import type { NextFunction, Request, Response } from 'express';
import { parseCidr } from '../../config/env.schema.js';

const CLOUDFLARE_HEADER = 'cf-connecting-ip';

/** Strips the IPv4-in-IPv6 wrapper (`::ffff:1.2.3.4`) Node adds on dual-stack sockets. */
const plain = (ip: string) => (ip.startsWith('::ffff:') && isIP(ip.slice(7)) === 4 ? ip.slice(7) : ip);

function blockList(cidrs: string[]): BlockList {
  const list = new BlockList();
  for (const cidr of cidrs) {
    const parsed = parseCidr(cidr);
    if (!parsed) throw new Error(`invalid trusted proxy address: ${cidr}`);
    if (parsed.prefix === null) list.addAddress(parsed.address, parsed.family);
    else list.addSubnet(parsed.address, parsed.prefix, parsed.family);
  }
  return list;
}

/**
 * With TRUSTED_PROXY_MODE=cloudflare, `req.ip` becomes the CF-Connecting-IP header, but only when the TCP peer
 * is one of the trusted proxy addresses. Anyone else sending that header (a direct hit on the origin) is ignored,
 * so the header cannot be used to dodge rate limits. Without the mode the header is never read.
 */
export function clientIpMiddleware(mode: 'none' | 'cloudflare', cidrs: string[]) {
  if (mode !== 'cloudflare') return (_req: Request, _res: Response, next: NextFunction) => next();
  const trusted = blockList(cidrs);
  return (req: Request, _res: Response, next: NextFunction) => {
    const peer = req.socket.remoteAddress ? plain(req.socket.remoteAddress) : undefined;
    const header = req.headers[CLOUDFLARE_HEADER];
    const value = typeof header === 'string' ? plain(header.trim()) : undefined;
    const version = peer ? isIP(peer) : 0;
    if (peer && version && value && isIP(value) && trusted.check(peer, version === 4 ? 'ipv4' : 'ipv6')) {
      Object.defineProperty(req, 'ip', { value, configurable: true });
    }
    next();
  };
}
