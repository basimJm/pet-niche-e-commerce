import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { CONTRACT_COVERAGE_FILE } from './contract-coverage-file.js';

interface OpenApi {
  paths: Record<string, Record<string, { operationId?: string }>>;
}

/**
 * Vitest globalSetup. With CONTRACT_COVERAGE_STRICT=1 (`npm run test:contract`) the full e2e run
 * fails unless every operation in the generated OpenAPI documents answered at least once and had
 * its real response checked against the declared schema.
 */
export default function setup() {
  writeFileSync(CONTRACT_COVERAGE_FILE, '');
  return () => {
    if (process.env.CONTRACT_COVERAGE_STRICT !== '1') return;
    const seen = new Set((existsSync(CONTRACT_COVERAGE_FILE) ? readFileSync(CONTRACT_COVERAGE_FILE, 'utf8') : '').split('\n').filter(Boolean));
    const missing = new Set<string>();
    for (const audience of ['customer', 'admin']) {
      const spec = JSON.parse(readFileSync(new URL(`../docs/openapi/${audience}.json`, import.meta.url), 'utf8')) as OpenApi;
      for (const [path, methods] of Object.entries(spec.paths)) {
        for (const [method, operation] of Object.entries(methods)) {
          const id = operation.operationId?.replace('_', '.');
          if (id && !seen.has(id)) missing.add(`${method.toUpperCase()} ${path} (${id})`);
        }
      }
    }
    rmSync(CONTRACT_COVERAGE_FILE, { force: true });
    if (missing.size) {
      throw new Error(`These operations were never exercised and checked by an e2e test:\n${[...missing].sort().join('\n')}`);
    }
  };
}
