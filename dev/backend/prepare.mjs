/*
 * What `cargo sqlx prepare` does for both servers, against databases of its
 * own with the current migrations. On production's Postgres version, so it
 * finds the same columns nullable.
 *
 * sqlx's own command empties `.sqlx` first and leaves it so when interrupted.
 * Here the queries are written elsewhere, and `.sqlx` changes only once all of
 * them are there, and only where they differ.
 */
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';
import { DATABASES, withClient } from './databases.mjs';
import { HOME, targetDir } from './paths.mjs';
import { run } from './processes.mjs';
import { replaceQueries } from './query-files.mjs';
import { BUILD_ENV, SERVERS, serverFolder } from './servers.mjs';

export async function prepareQueries(config) {
  await Promise.all(
    Object.keys(SERVERS).map((server) => prepareServer(config, server)),
  );
}

async function prepareServer(config, server) {
  const { name, folder, binary } = SERVERS[server];
  const database = `${DATABASES[server]}_prepare`;
  const recreate = (create) =>
    withClient(config, 'postgres', async (db) => {
      await db.query(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
      if (create) await db.query(`CREATE DATABASE ${database}`);
    });
  mkdirSync(HOME, { recursive: true });
  const written = mkdtempSync(path.join(HOME, `queries-${folder}-`));
  const options = {
    cwd: serverFolder(server),
    env: {
      ...BUILD_ENV,
      SQLX_OFFLINE: 'false',
      // Where the macros write each query they check.
      SQLX_OFFLINE_DIR: written,
      DATABASE_URL: `postgres://postgres@127.0.0.1:${config.ports.postgres}/${database}`,
      CARGO_TARGET_DIR: targetDir(`${server}-prepare`),
    },
  };

  console.log(`${name}: checking its queries …`);
  try {
    await recreate(true);
    await run(
      'cargo',
      ['sqlx', 'migrate', 'run', '--source', '../db/migrations'],
      options,
    );
    // The macros run only when the crate compiles.
    await run('cargo', ['clean', '--quiet', '-p', binary], options);
    await run('cargo', ['check', '--quiet', '--all-targets'], options);
    const { changed, removed } = replaceQueries(
      written,
      path.join(serverFolder(server), '.sqlx'),
    );
    console.log(
      `${name}: .sqlx is up to date, ${changed} written, ${removed} removed.`,
    );
  } catch (error) {
    console.error(`${name}:\n${error.message}`);
    process.exitCode = 1;
  } finally {
    rmSync(written, { recursive: true, force: true });
    await recreate(false);
  }
}
