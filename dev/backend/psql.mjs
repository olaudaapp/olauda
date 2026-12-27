import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { DATABASES } from './databases.mjs';
import { POSTGRES_BIN, TOOL_ENV } from './paths.mjs';

/** `which`: `app` or `auth`. */
export function openPsql(config, which = 'app') {
  const database = which === 'auth' ? DATABASES.auth : DATABASES.api;
  const { status } = spawnSync(
    path.join(POSTGRES_BIN, 'psql'),
    [
      '-h',
      '127.0.0.1',
      '-p',
      String(config.ports.postgres),
      '-U',
      'postgres',
      database,
    ],
    { stdio: 'inherit', env: TOOL_ENV },
  );
  process.exitCode = status ?? 1;
}
