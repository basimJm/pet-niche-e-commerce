import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Where the response contract interceptor records every operation it checked during an e2e run. */
export const CONTRACT_COVERAGE_FILE = join(tmpdir(), 'niche-contract-coverage.log');
