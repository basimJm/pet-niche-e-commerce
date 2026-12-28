// Builds each app for mock, dev and prod and asserts the mock data exists only in the mock build.
// Slow (three production builds per app), so it runs in CI as `pnpm test:mock-exclusion`, not with the unit tests.
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, readdirSync, readFileSync, renameSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const MARKER = 'niche-mock-data-marker';
// An app that has a mock loader must carry the mock data in its mock build; none may carry it elsewhere.
const APPS = ['niche-customer', 'niche-admin'].map((name) => ({ name, hasMocks: existsSync(join(name, 'src/infrastructure/mock-loader.ts')) }));
const TARGETS = [
  { env: 'mock', build: 'build:mock', expectMocks: true },
  { env: 'dev', build: 'build:dev', expectMocks: false },
  { env: 'prod', build: 'build', expectMocks: false },
];

function filesContaining(dir, needle, found = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) filesContaining(path, needle, found);
    else if (/\.(js|mjs|json|html|rsc|txt|map)$/.test(name) && readFileSync(path, 'utf8').includes(needle)) found.push(path);
  }
  return found;
}

for (const { name: app, hasMocks } of APPS) {
  for (const { env, build, expectMocks } of TARGETS) {
    const mustContain = expectMocks && hasMocks;
    test(`${app} ${env} build ${mustContain ? 'contains' : 'does not contain'} mock data`, () => {
      const envFile = join(app, `.env.${env}`);
      const example = `${envFile}.example`;
      // dev and prod builds read .env.dev/.env.prod; create them from the examples only for this test.
      const temp = env !== 'mock';
      const backup = `${envFile}.backup`;
      if (temp && existsSync(envFile)) renameSync(envFile, backup);
      if (temp) copyFileSync(example, envFile);
      try {
        execSync(`pnpm --filter ${app} ${build}`, { stdio: 'pipe', env: { ...process.env, NODE_ENV: 'production' } });
      } finally {
        if (temp) {
          execSync(`rm -f ${envFile}`);
          if (existsSync(backup)) renameSync(backup, envFile);
        }
      }
      const hits = filesContaining(join(app, '.next'), MARKER);
      if (mustContain) assert.ok(hits.length > 0, 'mock build must contain the mock data');
      else assert.deepEqual(hits, [], `mock data leaked into the ${env} build`);
    });
  }
}
