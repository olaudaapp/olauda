/*
 * `node dev`: the whole of Olauda on this computer. Runs on Windows, where the
 * backend goes to WSL, and on Linux. See README.md.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, watch } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { PASSWORD, stackConfig } from './config.mjs';

const DEV = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.dirname(DEV);
const ON_WINDOWS = process.platform === 'win32';
const READY_LINE = 'The backend is ready.';

const HELP = `node dev [command]

  (none)            start everything
  reset             throw all data away and fill in the start data again
  rebuild           compile the servers again and restart them
  status            what is running
  stop              stop a stack started elsewhere
  test              check a running stack from sign-in to live updates
  logs [api|auth]   follow a server's log
  psql [app|auth]   open a database
  prepare           update .sqlx after changing a query (needs a running stack)

  --port-offset N   move every port, to run beside another stack
  --watch           rebuild by itself whenever server code changes`;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    'port-offset': { type: 'string', default: '0' },
    watch: { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
});
const [command = 'up', argument] = positionals;
const config = stackConfig(Number(values['port-offset']));

/** `C:\code\olauda` is `/mnt/c/code/olauda` in WSL. */
function linuxPath(file) {
  if (!ON_WINDOWS) return file;
  const [, drive, rest] = /^([a-zA-Z]):(.*)$/.exec(file);
  return `/mnt/${drive.toLowerCase()}${rest.replaceAll('\\', '/')}`;
}

function backendCommand(...args) {
  const script = [
    'bash',
    linuxPath(path.join(DEV, 'backend/run.sh')),
    ...args,
    `--port-offset=${config.portOffset}`,
  ];
  return ON_WINDOWS
    ? ['wsl.exe', ['--exec', ...script]]
    : [script[0], script.slice(1)];
}

async function tell(method, route, body) {
  try {
    const response = await fetch(`${config.controlUrl}/__dev${route}`, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    const answer = await response.json();
    if (!response.ok) throw new Error(answer.error);
    return answer;
  } catch (error) {
    if (error.cause?.code !== 'ECONNREFUSED') throw error;
    throw new Error('The local stack is not running. Start it with: node dev', {
      cause: error,
    });
  }
}

function portInUse(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: '127.0.0.1' });
    socket
      .once('connect', () => resolve(true))
      .once('error', () => resolve(false));
    socket.once('connect', () => socket.destroy());
  });
}

function installDependencies(folder) {
  if (existsSync(path.join(folder, 'node_modules'))) return;
  console.log(`Installing the packages of ${path.relative(REPO, folder)} …`);
  const { status } = spawnSync('pnpm', ['install', '--frozen-lockfile'], {
    cwd: folder,
    stdio: 'inherit',
    // pnpm is a script on Windows, which only a shell runs.
    shell: ON_WINDOWS,
    env: { ...process.env, CI: 'true' },
  });
  if (status !== 0) throw new Error(`pnpm install failed in ${folder}`);
}

/** The two web apps, with the dev tools added to their pages. */
function startWebApp(name) {
  const child = spawn(
    process.execPath,
    [
      path.join(DEV, 'client/serve.mjs'),
      name,
      `--port-offset=${config.portOffset}`,
    ],
    { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] },
  );
  child.once('exit', (code) => {
    if (!stopping) shutDown(`The ${name} web server stopped.`, code || 1);
  });
  // It says so once it answers.
  const listening = new Promise((resolve) => child.once('message', resolve));
  return { child, listening };
}

let backend;
let webApps = [];
let stopping = false;

function shutDown(reason, exitCode = 0) {
  if (stopping) return;
  stopping = true;
  if (reason) console.log(reason);
  console.log('Stopping …');
  for (const app of webApps) app.child.kill();
  if (!backend || backend.exitCode !== null) process.exit(exitCode);
  backend.once('exit', () => process.exit(exitCode));
  // Its signal to stop; see backend/main.mjs.
  backend.stdin.end();
}

function printOverview() {
  console.log(`
  Olauda      ${config.appOrigin}
  Password    ${PASSWORD} for everyone, such as jonas@olauda.test
  Dev tools   the button at the bottom right of every page, or Alt+D

  r  rebuild the servers     d  reset the data     q  quit
`);
}

function listenForKeys() {
  if (!process.stdin.isTTY) return;
  process.stdin.setRawMode(true).resume().setEncoding('utf8');
  let confirming = false;
  process.stdin.on('data', (key) => {
    const run = (route) =>
      tell('POST', route).catch((error) => console.error(error.message));
    if (confirming) {
      confirming = false;
      if (key === 'y') return run('/reset');
      return console.log('Kept.');
    }
    if (key === 'q' || key === '\u0003') return shutDown();
    if (key === 'r') return run('/rebuild');
    if (key === 'd') {
      confirming = true;
      console.log('Throw all local data away? y/n');
    }
  });
}

function watchServerCode() {
  let timer;
  const folders = [
    'app/server/src',
    'app/db/migrations',
    'auth/server/src',
    'auth/db/migrations',
  ];
  for (const folder of folders) {
    watch(path.join(REPO, 'services', folder), { recursive: true }, () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!values.watch)
          return console.log('Server code changed. Press r to rebuild.');
        tell('POST', '/rebuild').catch((error) => console.error(error.message));
      }, 1_500);
    });
  }
}

async function up() {
  for (const name of ['app', 'authClient']) {
    if (await portInUse(config.ports[name])) {
      throw new Error(
        `Port ${config.ports[name]} is taken. Stop what uses it, or start with: node dev --port-offset 100`,
      );
    }
  }
  for (const folder of ['dev', 'services/app/client', 'services/auth/client']) {
    installDependencies(path.join(REPO, folder));
  }

  process.once('SIGINT', () => shutDown());
  process.once('SIGTERM', () => shutDown());
  const [program, args] = backendCommand('up');
  backend = spawn(program, args, { stdio: ['pipe', 'pipe', 'inherit'] });
  backend.once('exit', (code) =>
    shutDown(code ? 'The backend stopped.' : '', code ?? 1),
  );
  backend.stdout.setEncoding('utf8').on('data', (text) => {
    if (!text.includes(READY_LINE)) return void process.stdout.write(text);
    process.stdout.write(text.replace(`${READY_LINE}\n`, ''));
    webApps = ['app', 'auth'].map(startWebApp);
    Promise.all(webApps.map(({ listening }) => listening)).then(() => {
      printOverview();
      watchServerCode();
    });
  });
  listenForKeys();
}

async function status() {
  const state = await tell('GET', '/state');
  console.log(`${state.ready ? 'Running' : 'Starting'}: ${config.appOrigin}`);
  for (const { name, mode, modes } of state.services) {
    console.log(
      `  ${name}: ${modes.find(({ value }) => value === mode).label}`,
    );
  }
}

function runInBackend(...args) {
  const [program, programArgs] = backendCommand(...args);
  const child = spawn(program, programArgs, { stdio: 'inherit' });
  child.once('exit', (code) => process.exit(code ?? 1));
}

function followLog(server = 'api') {
  const script = `tail -n 60 -F "\${OLAUDA_DEV_HOME:-$HOME/.olauda-dev}/stacks/${config.portOffset}/logs/${server}.log"`;
  spawn(
    ON_WINDOWS ? 'wsl.exe' : 'bash',
    [...(ON_WINDOWS ? ['--exec', 'bash'] : []), '-c', script],
    {
      stdio: 'inherit',
    },
  );
}

const COMMANDS = {
  up,
  status,
  async reset() {
    await tell('POST', '/reset');
    console.log('The data is back to the start.');
  },
  async rebuild() {
    await tell('POST', '/rebuild');
    console.log('The servers run the current code.');
  },
  async stop() {
    await tell('POST', '/stop');
    console.log('Stopping.');
  },
  async test() {
    const { checkStack } = await import('./test/stack.mjs');
    process.exitCode = (await checkStack(config)) ? 0 : 1;
  },
  logs: () => followLog(argument),
  psql: () => runInBackend('psql', argument ?? 'app'),
  prepare: () => runInBackend('prepare'),
};

try {
  if (values.help || !(command in COMMANDS)) console.log(HELP);
  else await COMMANDS[command]();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
