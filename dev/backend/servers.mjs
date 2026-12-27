/* Builds and runs the API and the authorization server. */
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { REPO, TOOLS, targetDir } from './paths.mjs';
import { run, start, waitFor } from './processes.mjs';

export const SERVERS = {
  auth: {
    name: 'Authorization server',
    folder: 'auth',
    binary: 'auth-server',
    health: '/health',
  },
  api: {
    name: 'API',
    folder: 'app',
    binary: 'app-server',
    health: '/system/status',
  },
};

export const serverFolder = (server) =>
  path.join(REPO, 'services', SERVERS[server].folder, 'server');

export const BUILD_ENV = {
  ...process.env,
  PATH: `${homedir()}/.cargo/bin:${process.env.PATH}`,
  OPENSSL_INCLUDE_DIR: path.join(TOOLS, 'openssl/include'),
  OPENSSL_LIB_DIR: path.join(TOOLS, 'openssl/lib'),
  OPENSSL_NO_VENDOR: '1',
  CARGO_PROFILE_DEV_DEBUG: 'line-tables-only',
  CARGO_TERM_COLOR: 'never',
};

/** Rejects with the compiler's errors. */
export async function build(server) {
  try {
    await run('cargo', ['build', '--quiet'], {
      cwd: serverFolder(server),
      env: { ...BUILD_ENV, CARGO_TARGET_DIR: targetDir(server) },
    });
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(
        'Rust is missing. Install it in Linux with https://rustup.rs',
        { cause: error },
      );
    }
    const message = error.message;
    const start = message.search(/^error/m);
    throw new Error(start < 0 ? message : message.slice(start), {
      cause: error,
    });
  }
}

/** One log line of a server as a person reads it. */
export function readable(line) {
  let entry;
  try {
    entry = JSON.parse(line);
  } catch {
    return { level: 'INFO', text: line };
  }
  const { message, ...fields } = entry.fields ?? {};
  const details = Object.entries({ ...entry.span, ...fields })
    .filter(([name]) => name !== 'name')
    .map(
      ([name, value]) =>
        `${name}=${typeof value === 'string' ? value : JSON.stringify(value)}`,
    )
    .join(' ');
  const time = new Date(entry.timestamp).toLocaleTimeString('de-DE');
  return {
    level: entry.level,
    text: `${time} ${entry.level.padEnd(5)} ${message ?? ''} ${details}`.trimEnd(),
  };
}

/** `onProblem` gets every warning and error the server logs. */
export async function startServer(
  server,
  { config, env, stateDir, onProblem },
) {
  const logFile = path.join(stateDir, `logs/${server}.log`);
  // Started outside the repository, where no `.env` is found.
  const cwd = path.join(stateDir, 'run');
  mkdirSync(cwd, { recursive: true });
  const last = [];
  const child = start(
    path.join(targetDir(server), 'debug', SERVERS[server].binary),
    [],
    {
      cwd,
      env,
      logFile,
      onLine(line) {
        const { level, text } = readable(line);
        last.push(text);
        if (last.length > 12) last.shift();
        if (level === 'WARN' || level === 'ERROR') onProblem(text);
        return text;
      },
    },
  );
  const ready = await waitFor(
    async () =>
      (
        await fetch(
          `http://127.0.0.1:${config.ports[server]}${SERVERS[server].health}`,
        )
      ).ok,
    { seconds: 60, gone: child.exited },
  );
  if (!ready) {
    await child.stop();
    throw new Error(
      `${SERVERS[server].name} did not start:\n${last.join('\n')}`,
    );
  }
  return child;
}
