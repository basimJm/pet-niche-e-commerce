import { safeInternalPath } from './links';

/** Only same-site relative paths may be used as a post-login destination (blocks open redirects). */
export const safeNext = safeInternalPath;

/** Swaps (or adds) the locale prefix of an internal path. */
export function switchLocalePath(pathname: string, to: string): string {
  const rest = pathname.replace(/^\/(ar|en)(?=\/|$)/, '');
  return `/${to}${rest}`;
}
