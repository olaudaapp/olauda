/*
 * Seeds in a thread of its own, which loads these files anew: a reset picks up
 * changes to the start data without restarting the stack.
 */
import { workerData } from 'node:worker_threads';
import { DATABASES, withClient } from '../backend/databases.mjs';
import { FileStore } from '../backend/outside/file-store.mjs';
import { seed } from './index.mjs';

const { config, stateDir, secrets } = workerData;
await withClient(config, DATABASES.api, (appDb) =>
  withClient(config, DATABASES.auth, (authDb) =>
    seed({ appDb, authDb, store: new FileStore(stateDir), secrets }),
  ),
);
