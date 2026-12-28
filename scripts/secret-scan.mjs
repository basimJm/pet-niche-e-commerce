import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

export const RULES = [
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['GitHub token', /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{30,}\b/],
  ['Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/],
  ['JWT', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/],
  ['URI with password', /\b(?:mongodb(?:\+srv)?|redis|rediss|postgres|mysql|amqp):\/\/[^\s:@/'"]+:[^\s@/'"]{3,}@/],
  ['assigned secret', /\b(?:secret|password|passwd|token|api[_-]?key|private[_-]?key)\w*\s*[:=]\s*['"][A-Za-z0-9+/_-]{20,}['"]/i],
];

/** A line, or the line after a `secret-scan:allow` comment (test fixtures, documented placeholders), is skipped. */
export function scanText(text, file = 'input') {
  const findings = [];
  const lines = text.split('\n');
  lines.forEach((line, index) => {
    if (line.includes('secret-scan:allow') || lines[index - 1]?.includes('secret-scan:allow')) return;
    for (const [name, pattern] of RULES) if (pattern.test(line)) findings.push({ file, line: index + 1, rule: name });
  });
  return findings;
}

export function trackedFiles(cwd = process.cwd()) {
  const out = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return out.split('\0').filter((f) => f && !/\.(png|jpe?g|webp|gif|ico|woff2?|pdf|lock)$/.test(f) && !f.endsWith('pnpm-lock.yaml') && !f.endsWith('package-lock.json'));
}

export function scanRepository(cwd = process.cwd()) {
  return trackedFiles(cwd).flatMap((file) => {
    try {
      return scanText(readFileSync(`${cwd}/${file}`, 'utf8'), file);
    } catch {
      return [];
    }
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const findings = scanRepository();
  for (const f of findings) console.error(`${f.file}:${f.line} ${f.rule}`);
  console.log(`secret scan: ${findings.length} finding(s)`);
  process.exit(findings.length ? 1 : 0);
}
