import { cpSync, existsSync } from 'node:fs';
import { join } from 'node:path';

/** Next standalone output omits static assets and public files; copy them next to server.js. */
export function copyStandaloneAssets(appDir) {
  const target = join(appDir, '.next', 'standalone', appDir.split('/').pop());
  if (!existsSync(target)) throw new Error(`standalone output not found: ${target}`);
  cpSync(join(appDir, '.next', 'static'), join(target, '.next', 'static'), { recursive: true });
  if (existsSync(join(appDir, 'public'))) cpSync(join(appDir, 'public'), join(target, 'public'), { recursive: true });
  return target;
}

if (import.meta.url === `file://${process.argv[1]}`) copyStandaloneAssets(process.cwd());
