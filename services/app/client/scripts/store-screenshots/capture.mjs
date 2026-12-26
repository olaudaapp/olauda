/*
 * Captures the screens of the App Store screenshots in the real iOS app, on
 * Revyl's simulators, into `store/captures/<device>/<locale>/`, where
 * `generate.mjs` frames them.
 *
 *   revyl build --build-profile screenshots --platform ios --branch store-screenshots
 *   pnpm store:capture [device,…]
 *
 * The build carries the made-up class (`demoApp.mjs`) and moves on to its next
 * screen with every tap. Needs the Revyl CLI, signed in, and a free device.
 */
import { execFile } from 'node:child_process';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { LOCALES } from './demoClass.mjs';
import { APP_STORE, captureFile } from './frame.mjs';
import { SCREENS } from './screens.mjs';

const CLIENT_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const APP_ID = '5ef4becf-5617-41cd-a7d4-5c5a4572790b';
const BRANCH = 'store-screenshots';

// Any place on the page, in points: every tap is the demo's own.
const NEXT_SCREEN = { x: 200, y: 300 };
// Where an iPad's settings list Multitasking & Gestures, in landscape.
const MULTITASKING_ROW = { x: 161, y: 600 };
// Until a launched app, or one that moves on, has drawn its screen.
const LAUNCH_MS = 10_000;
const RELOAD_MS = 3500;
const SETTINGS_MS = 3000;
const SETTINGS_ATTEMPTS = 5;
const SCREEN_TIMEOUT_MS = 30_000;

const run = promisify(execFile);

async function revyl(...args) {
  const { stdout } = await run('revyl', ['device', ...args, '--json'], {
    cwd: CLIENT_ROOT,
  });
  return JSON.parse(stdout);
}

const startSession = ({ simulator }) =>
  revyl(
    'start',
    '--platform=ios',
    `--device-model=${simulator.model}`,
    `--os-version=${simulator.system}`,
    `--app-id=${APP_ID}`,
    `--branch=${BRANCH}`,
    '--appearance=light',
    '--no-open',
    ...(simulator.options ?? []),
  );

/** The middle of the button on screen whose label starts with `label`. */
async function findButton(session, label) {
  const { hierarchy } = await revyl('hierarchy', `--session-id=${session}`);
  const find = (elements) => {
    for (const { AXLabel, type, frame, children } of elements) {
      if (type === 'Button' && AXLabel?.startsWith(label)) {
        return { x: frame.x + frame.width / 2, y: frame.y + frame.height / 2 };
      }
      const found = find(children ?? []);
      if (found) return found;
    }
    return null;
  };
  return find(JSON.parse(hierarchy));
}

/**
 * Has an iPad show its apps full screen. In windows, as it comes, it writes the
 * app's name beside the time and a handle into the corner.
 */
async function useFullScreenApps(session) {
  await revyl('open-app', 'settings', `--session-id=${session}`);
  await wait(LAUNCH_MS);
  let fullScreen = null;
  for (let attempt = 0; !fullScreen; attempt++) {
    if (attempt === SETTINGS_ATTEMPTS) {
      throw new Error('The multitasking settings did not open');
    }
    // The list still moves while it loads, so a tap may open another page.
    await tap(session, MULTITASKING_ROW);
    await wait(SETTINGS_MS);
    fullScreen = await findButton(session, 'Full Screen Apps');
  }
  await tap(session, fullScreen);
  await wait(SETTINGS_MS);
  await revyl('home', `--session-id=${session}`);
  await revyl('launch', `--session-id=${session}`);
  // The home screen turns the iPad upright.
  await wait(SETTINGS_MS);
  await revyl('set-orientation', 'landscape', `--session-id=${session}`);
}

const tap = (session, { x, y }) =>
  revyl(
    'tap',
    `--x=${Math.round(x)}`,
    `--y=${Math.round(y)}`,
    `--session-id=${session}`,
  );

/** Saves the screen once two captures in a row are the same. */
async function captureScreen(session, file) {
  const deadline = Date.now() + SCREEN_TIMEOUT_MS;
  let last = null;
  while (Date.now() < deadline) {
    await revyl('screenshot', `--session-id=${session}`, `--out=${file}`);
    const image = await readFile(file);
    if (last?.equals(image)) return;
    last = image;
  }
  await rm(file);
  throw new Error(`The screen kept changing: ${file}`);
}

async function captureDevice(device) {
  const { session_id: session, viewer_url: viewer } =
    await startSession(device);
  console.log(`${device.simulator.model}: ${viewer}`);
  try {
    if (device.simulator.model.startsWith('iPad')) {
      await useFullScreenApps(session);
    }
    await wait(LAUNCH_MS);
    for (const locale of LOCALES) {
      for (const screen of SCREENS) {
        const file = fileURLToPath(captureFile(device, locale, screen));
        await mkdir(new URL('./', captureFile(device, locale, screen)), {
          recursive: true,
        });
        await captureScreen(session, file);
        console.log(file);
        await tap(session, NEXT_SCREEN);
        await wait(RELOAD_MS);
      }
    }
  } finally {
    await revyl('stop', `--session-id=${session}`);
  }
}

const devices = APP_STORE.filter(({ simulator }) => simulator);
const names = process.argv[2]?.split(',') ?? devices.map(({ name }) => name);
for (const name of names) {
  const device = devices.find((candidate) => candidate.name === name);
  if (!device) {
    throw new Error(
      `Expected a comma-separated selection of ${devices.map((d) => d.name).join(',')}`,
    );
  }
  // One after the other: a free plan runs few devices at once.
  await captureDevice(device);
}
