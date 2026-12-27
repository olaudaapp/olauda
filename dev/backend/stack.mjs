/* Starts everything in order and keeps it running. */
import { Worker } from 'node:worker_threads';
import { startControl } from './control.mjs';
import {
  DATABASES,
  createDatabases,
  reconcileMigrations,
  startPostgres,
  startRedis,
  withClient,
} from './databases.mjs';
import { serverEnvironments } from './environment.mjs';
import { OutsideServices } from './outside/index.mjs';
import { portInUse } from './processes.mjs';
import { loadSecrets } from './secrets.mjs';
import { SERVERS, build, startServer } from './servers.mjs';

// Printed for the CLI, which starts the web apps then.
export const READY_LINE = 'The backend is ready.';

export class Stack {
  ready = false;

  #config;
  #directory;
  #secrets = loadSecrets();
  #outside;
  #services = [];
  #servers = {};
  #stopping = false;
  /** Resets and rebuilds wait for each other. */
  #work = Promise.resolve();

  constructor(config, directory) {
    this.#config = config;
    this.#directory = directory;
    this.#outside = new OutsideServices(directory);
  }

  async start() {
    await this.#checkPorts();
    this.#services.push(
      await startPostgres(this.#config, this.#directory),
      await startRedis(this.#config, this.#directory),
    );
    await createDatabases(this.#config);
    this.control = await startControl({
      config: this.#config,
      outside: this.#outside,
      stack: this,
    });
    await this.#build();
    await this.#checkMigrations();
    await this.#startServers();
    if (await this.#isEmpty()) await this.#seed();
    this.ready = true;
    console.log(READY_LINE);
  }

  async #checkPorts() {
    for (const name of ['postgres', 'redis', 'control', 'auth', 'api']) {
      const port = this.#config.ports[name];
      if (await portInUse(port)) {
        throw new Error(
          `Port ${port} (${name}) is taken, perhaps by another local stack. Stop that one with \`node dev stop\`, or start this one with \`node dev --port-offset 100\`.`,
        );
      }
    }
  }

  async #build() {
    console.log(
      'Building the servers. The first time takes about two minutes …',
    );
    const results = await Promise.allSettled(Object.keys(SERVERS).map(build));
    const failed = results.find(({ status }) => status === 'rejected');
    if (failed) throw failed.reason;
  }

  async #checkMigrations() {
    for (const server of Object.keys(SERVERS)) {
      const changed = await reconcileMigrations(this.#config, server);
      if (changed.length === 0) continue;
      console.log(
        `Migrations changed after they ran (${changed.join(', ')}). Starting over with fresh data.`,
      );
      await createDatabases(this.#config, { recreate: true });
      this.#outside.store.clear();
      return;
    }
  }

  async #startServers() {
    // The API asks the authorization server for its keys as it starts.
    for (const server of ['auth', 'api']) await this.#startServer(server);
  }

  async #startServer(server) {
    const child = await startServer(server, {
      config: this.#config,
      env: serverEnvironments(this.#config, this.#secrets)[server],
      stateDir: this.#directory,
      onProblem: (text) => {
        if (this.ready) this.report(`${SERVERS[server].name}: ${text}`);
      },
    });
    this.#servers[server] = child;
    child.exited.then((code) => {
      if (child.stopping || this.#stopping) return;
      this.report(
        `${SERVERS[server].name} stopped with code ${code}. Starting it again.`,
      );
      this.#startServer(server).catch((error) => this.report(error.message));
    });
  }

  async #stopServers() {
    await Promise.all(
      Object.values(this.#servers).map((child) => child.stop()),
    );
    this.#servers = {};
  }

  #isEmpty() {
    return withClient(this.#config, DATABASES.api, async (db) => {
      const { rows } = await db.query(
        'SELECT NOT EXISTS (SELECT 1 FROM users) AS empty',
      );
      return rows[0].empty;
    });
  }

  #seed() {
    console.log('Filling the databases …');
    return new Promise((resolve, reject) => {
      new Worker(new URL('../seed/worker.mjs', import.meta.url), {
        workerData: {
          config: this.#config,
          stateDir: this.#directory,
          secrets: this.#secrets,
        },
      })
        .once('error', reject)
        .once('exit', resolve);
    });
  }

  #queue(work) {
    this.#work = this.#work.catch(() => {}).then(work);
    return this.#work;
  }

  /** Back to the start data: everything anyone changed is gone. */
  reset() {
    return this.#queue(async () => {
      this.ready = false;
      await this.#stopServers();
      await createDatabases(this.#config, { recreate: true });
      this.#outside.store.clear();
      this.#outside.mailbox.clear();
      this.#outside.resetModes();
      await this.#startServers();
      await this.#seed();
      this.ready = true;
      console.log('The data is back to the start.');
    });
  }

  /** The old servers keep running until the new ones compiled. */
  rebuild() {
    return this.#queue(async () => {
      await this.#build();
      await this.#stopServers();
      await this.#checkMigrations();
      await this.#startServers();
      if (await this.#isEmpty()) await this.#seed();
      console.log('The servers run the current code.');
    });
  }

  /** The API keeps what OpenHolidays answered, in memory as well. */
  forgetHolidays() {
    return this.#queue(async () => {
      await this.#servers.api.stop();
      await withClient(this.#config, DATABASES.api, (db) =>
        db.query('DELETE FROM open_holidays_answers'),
      );
      await this.#startServer('api');
    });
  }

  report(text) {
    if (!this.#stopping) console.log(text);
  }

  async stop(exitCode = 0) {
    if (this.#stopping) return;
    this.#stopping = true;
    await this.#stopServers();
    this.control?.close();
    await Promise.all(this.#services.map((service) => service.stop()));
    process.exit(exitCode);
  }
}
