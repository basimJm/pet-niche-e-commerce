import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scanText } from './secret-scan.mjs';

const fake = (parts) => parts.join('');

test('flags real-looking secrets', () => {
  const lines = [
    fake(['-----BEGIN RSA ', 'PRIVATE KEY-----']),
    fake(['AKIA', 'ABCDEFGHIJKLMNOP']),
    fake(['ghp_', 'a'.repeat(36)]),
    fake(['mongodb://admin:', 'hunter22@host:27017/db']),
    fake(['const apiKey = "', 'abcdefghijklmnopqrstuvwx', '"']),
  ];
  const rules = scanText(lines.join('\n')).map((f) => f.rule);
  assert.deepEqual(rules, ['private key', 'AWS access key', 'GitHub token', 'URI with password', 'assigned secret']);
});

test('ignores placeholders, empty values and allow-listed lines', () => {
  const text = ['JWT_SECRET=', 'mongodb://localhost:27018/niche', 'password: "short"', `const k = "${'x'.repeat(30)}" // secret-scan:allow`, '// secret-scan:allow fixture', 'redis://u:pass123@h'].join('\n');
  assert.deepEqual(scanText(text), []);
});
