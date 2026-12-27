/*
 * The part of the local stack that runs on Linux: Postgres, Redis, the dev
 * tools' server, the API and the authorization server. `cli.mjs` starts it and
 * holds its standard input open; once that closes, however the CLI ended,
 * everything here stops too.
 */
import { mkdirSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

// Before anything reads the time: the seeded groups are in Berlin.
process.env.TZ = 'Europe/Berlin';

const { stackConfig } = await import('../config.mjs');
const { stateDir } = await import('./paths.mjs');
const { Stack } = await import('./stack.mjs');
const { prepareQueries } = await import('./prepare.mjs');
const { openPsql } = await import('./psql.mjs');

const {
  positionals: [command, argument],
  values,
} = parseArgs({
  allowPositionals: true,
  options: { 'port-offset': { type: 'string', default: '0' } },
});
const config = stackConfig(Number(values['port-offset']));

switch (command) {
  case 'up': {
    const directory = stateDir(config.portOffset);
    mkdirSync(path.join(directory, 'logs'), { recursive: true });
    for (const log of ['api', 'auth', 'postgres', 'redis']) {
      const file = path.join(directory, `logs/${log}.log`);
      const { size = 0 } = statSync(file, { throwIfNoEntry: false }) ?? {};
      if (size > 20_000_000) rmSync(file);
    }
    const stack = new Stack(config, directory);
    const stop = () => stack.stop();
    process.stdin.resume().once('end', stop).once('close', stop);
    process.once('SIGINT', stop).once('SIGTERM', stop).once('SIGHUP', stop);
    try {
      await stack.start();
    } catch (error) {
      console.error(`\n${error.message}`);
      await stack.stop(1);
    }
    break;
  }
  case 'psql':
    openPsql(config, argument);
    break;
  case 'prepare':
    await prepareQueries(config);
    break;
  default:
    console.error(`Unknown command: ${command}`);
    process.exitCode = 1;
}
