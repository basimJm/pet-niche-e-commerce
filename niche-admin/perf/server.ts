import { spawn, type ChildProcess } from 'node:child_process';

/** Starts `next start` for the production build on the given port and waits until it answers. */
export async function startServer(port: number): Promise<ChildProcess> {
  const child = spawn('pnpm', ['exec', 'next', 'start', '-p', String(port)], { stdio: 'ignore' });
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(`http://localhost:${port}/en/login`)).ok) return child;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  child.kill();
  throw new Error('The production server did not start. Run `pnpm build:mock` first.');
}
