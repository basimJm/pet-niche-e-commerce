import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { copyStandaloneAssets } from './standalone-assets.mjs';

function fakeApp() {
  const app = join(mkdtempSync(join(tmpdir(), 'niche-')), 'demo-app');
  mkdirSync(join(app, '.next', 'static', 'css'), { recursive: true });
  mkdirSync(join(app, '.next', 'standalone', 'demo-app'), { recursive: true });
  writeFileSync(join(app, '.next', 'static', 'css', 'a.css'), 'body{}');
  return app;
}

test('copies static assets and public files next to server.js', () => {
  const app = fakeApp();
  mkdirSync(join(app, 'public'));
  writeFileSync(join(app, 'public', 'robots.txt'), 'x');
  const target = copyStandaloneAssets(app);
  assert.equal(readFileSync(join(target, '.next', 'static', 'css', 'a.css'), 'utf8'), 'body{}');
  assert.equal(readFileSync(join(target, 'public', 'robots.txt'), 'utf8'), 'x');
});

test('works without a public folder and fails clearly without a build', () => {
  assert.ok(copyStandaloneAssets(fakeApp()));
  assert.throws(() => copyStandaloneAssets(join(tmpdir(), 'no-such-app')), /standalone output not found/);
});
