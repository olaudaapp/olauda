import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

export const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
export const HOME =
  process.env.OLAUDA_DEV_HOME ?? path.join(homedir(), '.olauda-dev');
export const TOOLS = path.join(HOME, 'tools');

const system = path.join(TOOLS, 'system/usr');
const multiarch = readFileSync(path.join(TOOLS, 'multiarch'), 'utf8').trim();

export const POSTGRES_BIN = path.join(system, 'lib/postgresql/18/bin');
export const REDIS_SERVER = path.join(system, 'bin/redis-server');

/** What the programs in `TOOLS` need to find their libraries. */
export const TOOL_ENV = {
  ...process.env,
  LD_LIBRARY_PATH: path.join(system, 'lib', multiarch),
};

// Checkouts build apart, or each start would rebuild what the other built.
const checkout = createHash('sha256').update(REPO).digest('hex').slice(0, 8);
export const targetDir = (service) =>
  path.join(HOME, 'target', checkout, service);

/** One running stack's data, logs and stored files. */
export const stateDir = (portOffset) =>
  path.join(HOME, 'stacks', String(portOffset));
