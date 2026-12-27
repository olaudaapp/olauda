/* Postgres and Redis as production runs them, with their data under
 * `~/.olauda-dev`. */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { POSTGRES_BIN, REDIS_SERVER, REPO, TOOL_ENV } from './paths.mjs';
import { run, start, waitFor } from './processes.mjs';

export const DATABASES = { api: 'olauda_app', auth: 'olauda_auth' };

export function connection(config, database) {
  return {
    host: '127.0.0.1',
    port: config.ports.postgres,
    user: 'postgres',
    database,
  };
}

export async function withClient(config, database, work) {
  const client = new pg.Client(connection(config, database));
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

export async function startPostgres(config, stateDir) {
  const data = path.join(stateDir, 'postgres');
  if (!existsSync(path.join(data, 'PG_VERSION'))) {
    await run(
      path.join(POSTGRES_BIN, 'initdb'),
      [
        '-D',
        data,
        '-U',
        'postgres',
        '-A',
        'trust',
        '-E',
        'UTF8',
        '--locale=C.UTF-8',
        '--no-instructions',
      ],
      { env: TOOL_ENV },
    );
  }
  const settings = {
    port: config.ports.postgres,
    listen_addresses: '127.0.0.1',
    unix_socket_directories: '',
    shared_preload_libraries: 'pg_cron,pg_stat_statements',
    'cron.database_name': DATABASES.api,
    'cron.use_background_workers': 'on',
    max_worker_processes: 24,
    // Losing the last seconds in a power cut costs nothing here.
    fsync: 'off',
    synchronous_commit: 'off',
  };
  const server = start(
    path.join(POSTGRES_BIN, 'postgres'),
    [
      '-D',
      data,
      ...Object.entries(settings).flatMap(([name, value]) => [
        '-c',
        `${name}=${value}`,
      ]),
    ],
    {
      env: TOOL_ENV,
      logFile: path.join(stateDir, 'logs/postgres.log'),
      // Ends open connections instead of waiting for them.
      stopSignal: 'SIGINT',
    },
  );
  const ready = await waitFor(
    () => withClient(config, 'postgres', () => true),
    { seconds: 30, gone: server.exited },
  );
  if (!ready)
    throw new Error(
      `Postgres did not start. See ${stateDir}/logs/postgres.log`,
    );
  return server;
}

export async function startRedis(config, stateDir) {
  mkdirSync(path.join(stateDir, 'redis'), { recursive: true });
  return start(
    REDIS_SERVER,
    [
      '--port',
      String(config.ports.redis),
      '--bind',
      '127.0.0.1',
      '--dir',
      path.join(stateDir, 'redis'),
      '--save',
      '',
      '--maxmemory-policy',
      'noeviction',
    ],
    { env: TOOL_ENV, logFile: path.join(stateDir, 'logs/redis.log') },
  );
}

export async function createDatabases(config, { recreate = false } = {}) {
  await withClient(config, 'postgres', async (client) => {
    for (const name of Object.values(DATABASES)) {
      if (recreate)
        await client.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      const { rowCount } = await client.query(
        'SELECT 1 FROM pg_database WHERE datname = $1',
        [name],
      );
      if (rowCount === 0) await client.query(`CREATE DATABASE ${name}`);
    }
  });
}

const sha384 = (text) => createHash('sha384').update(text).digest('hex');

/**
 * sqlx refuses to start when an applied migration's file changed. Git turns
 * line endings around on Windows, which is no change; the stored checksum then
 * follows the file. Returns the migrations that really differ.
 */
export async function reconcileMigrations(config, service) {
  const folder = path.join(
    REPO,
    'services',
    service === 'api' ? 'app' : 'auth',
    'db/migrations',
  );
  const files = new Map(
    readdirSync(folder)
      .filter((name) => name.endsWith('.sql'))
      .map((name) => [String(Number.parseInt(name, 10)), name]),
  );
  return withClient(config, DATABASES[service], async (client) => {
    const {
      rows: [{ exists }],
    } = await client.query(
      `SELECT to_regclass('_sqlx_migrations') IS NOT NULL AS exists`,
    );
    if (!exists) return [];
    const { rows } = await client.query(
      `SELECT version::text, encode(checksum, 'hex') AS checksum FROM _sqlx_migrations`,
    );
    const changed = [];
    for (const { version, checksum } of rows) {
      const name = files.get(version);
      if (!name) {
        changed.push(`${version} (its file is gone)`);
        continue;
      }
      const text = readFileSync(path.join(folder, name), 'utf8');
      const current = sha384(text);
      if (current === checksum) continue;
      const unix = text.replaceAll('\r\n', '\n');
      if (
        ![sha384(unix), sha384(unix.replaceAll('\n', '\r\n'))].includes(
          checksum,
        )
      ) {
        changed.push(name);
        continue;
      }
      await client.query(
        `UPDATE _sqlx_migrations SET checksum = decode($2, 'hex') WHERE version = $1`,
        [version, current],
      );
    }
    return changed;
  });
}
