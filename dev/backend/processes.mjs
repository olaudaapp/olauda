import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import net from 'node:net';
import { createInterface } from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';

const STOP_GRACE_MS = 8_000;

/**
 * A long-running program whose output goes to a log file, and line by line to
 * `onLine`. `exited` resolves once it is gone.
 */
export function start(
  command,
  args,
  { logFile, onLine, stopSignal, ...options },
) {
  const child = spawn(command, args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    ...options,
  });
  const log = createWriteStream(logFile, { flags: 'a' });
  for (const stream of [child.stdout, child.stderr]) {
    createInterface({ input: stream }).on('line', (line) => {
      const shown = onLine ? onLine(line) : line;
      if (shown != null) log.write(`${shown}\n`);
    });
  }
  const exited = new Promise((resolve) => {
    child.once('error', (error) => {
      log.write(`${error.message}\n`);
      resolve(-1);
    });
    child.once('exit', (code) => resolve(code ?? -1));
  });

  let stopping = false;
  return {
    exited,
    get stopping() {
      return stopping;
    },
    async stop() {
      stopping = true;
      child.kill(stopSignal ?? 'SIGTERM');
      const inTime = await Promise.race([
        exited.then(() => true),
        sleep(STOP_GRACE_MS, false, { ref: false }),
      ]);
      if (!inTime) child.kill('SIGKILL');
      await exited;
    },
  };
}

/** Runs a program to its end; rejects with its output when it fails. */
export function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      ...options,
    });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding('utf8').on('data', (chunk) => {
        output += chunk;
      });
    }
    child.once('error', reject);
    child.once('exit', (code) =>
      code === 0
        ? resolve(output)
        : reject(new Error(output.trim() || `${command} exited with ${code}`)),
    );
  });
}

export function portInUse(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: '127.0.0.1' });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
  });
}

/** Asks `ready` until it answers true, the time is up or `gone` resolves. */
export async function waitFor(ready, { seconds, gone }) {
  let isGone = false;
  gone?.then(() => {
    isGone = true;
  });
  const until = Date.now() + seconds * 1000;
  while (Date.now() < until && !isGone) {
    if (await ready().catch(() => false)) return true;
    await sleep(100);
  }
  return false;
}
