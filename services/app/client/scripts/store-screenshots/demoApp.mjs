/*
 * Runs in the iOS app of the screenshot build (`buildDemo.mjs`) ahead of the
 * app's own code, and gives it the made-up class: its requests are answered
 * here, so nothing leaves the device, and the clock stands where each screen
 * needs it. A tap anywhere on the page moves on to the next screen, and after
 * the last one to the next language.
 */
import { API_PATH, AUTH_PATH, LOCALES, respond } from './demoClass.mjs';
import {
  BROWSER_LOCALE,
  FIRST_GREETING_PICK,
  SCREENS,
  TIME_ZONE,
  showSolutionLabel,
} from './screens.mjs';

const STEPS = LOCALES.flatMap((locale) =>
  SCREENS.map((screen) => ({ locale, screen })),
);
// Lasts until the app is quit, so every launch starts with the first screen.
const STEP_KEY = 'demo-step';
const stepIndex = Number(sessionStorage.getItem(STEP_KEY)) || 0;
const { locale, screen } = STEPS[stepIndex];

// An iPhone Duo's inner display included, which is no taller than a phone is.
const isPhone = () => Math.min(innerWidth, innerHeight) < 700;

function moveOnWithTap() {
  addEventListener(
    'pointerup',
    (event) => {
      event.stopImmediatePropagation();
      sessionStorage.setItem(STEP_KEY, (stepIndex + 1) % STEPS.length);
      location.reload();
    },
    { capture: true },
  );
}

function answerRequests() {
  const fetchFile = window.fetch;
  window.fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.pathname === `${AUTH_PATH}/token`) {
      return Response.json({ access_token: 'demo', expires_in: 300 });
    }
    if (!url.pathname.startsWith(`${API_PATH}/`)) return fetchFile(request);
    const path = url.pathname.slice(API_PATH.length);
    // Live updates stay quiet: nothing changes while the screenshot is taken.
    if (path.startsWith('/events')) return new Response(new ReadableStream());
    const answer = respond(request.method, path, url.searchParams, locale, {
      compactDemo: isPhone(),
    });
    if (!answer) {
      return Response.json({ error: 'not in the demo' }, { status: 404 });
    }
    return answer.body === null
      ? new Response(null, { status: 204 })
      : Response.json(answer.body);
  };
}

/**
 * A stored session, so the app opens on the class, and no request for
 * permission to send notifications over it.
 */
function answerNativeCalls() {
  const callNative = window.Capacitor.nativePromise;
  const answers = {
    'SecureStorage.internalGetItem': ({ prefixedKey }) => ({
      data: prefixedKey.endsWith('refresh-token') ? '"demo"' : null,
    }),
    'SecureStorage.internalSetItem': () => ({}),
    'SecureStorage.internalRemoveItem': () => ({ success: true }),
    'EncryptedPush.token': () => ({ token: null }),
    'EncryptedPush.clear': () => ({}),
  };
  window.Capacitor.nativePromise = async (plugin, method, options) => {
    const answer = answers[`${plugin}.${method}`];
    return answer ? answer(options ?? {}) : callNative(plugin, method, options);
  };
}

/** Has dates read and written in the demo's time zone, at its fixed time. */
function standStill() {
  const now = Date.parse(screen.time);
  // Everything the demo shows lies in winter.
  const offset = 60 * 60 * 1000;
  const SystemDate = Date;
  const { prototype } = SystemDate;
  const shifted = (date) => new SystemDate(date.getTime() + offset);

  SystemDate.now = () => now;
  prototype.getTimezoneOffset = () => -offset / 60_000;
  for (const part of DATE_PARTS) {
    prototype[`get${part}`] = function () {
      return shifted(this)[`getUTC${part}`]();
    };
    if (part === 'Day') continue;
    prototype[`set${part}`] = function (...values) {
      const date = shifted(this);
      date[`setUTC${part}`](...values);
      return this.setTime(date.getTime() - offset);
    };
  }
  window.Date = new Proxy(SystemDate, {
    construct: (_, parts) => {
      if (parts.length === 0) return new SystemDate(now);
      if (parts.length > 1) {
        return new SystemDate(SystemDate.UTC(...parts) - offset);
      }
      const [value] = parts;
      return new SystemDate(isLocalTime(value) ? `${value}+01:00` : value);
    },
  });

  const inDemoZone = ([locales, options]) => [
    locales ?? BROWSER_LOCALE[locale],
    { ...options, timeZone: options?.timeZone ?? TIME_ZONE },
  ];
  for (const method of [
    'toLocaleString',
    'toLocaleDateString',
    'toLocaleTimeString',
  ]) {
    const write = prototype[method];
    prototype[method] = function (...args) {
      return write.apply(this, inDemoZone(args));
    };
  }
  Intl.DateTimeFormat = new Proxy(Intl.DateTimeFormat, {
    construct: (Format, args) => new Format(...inDemoZone(args)),
    apply: (Format, _, args) => new Format(...inDemoZone(args)),
  });
}

const DATE_PARTS = [
  'FullYear',
  'Month',
  'Date',
  'Day',
  'Hours',
  'Minutes',
  'Seconds',
  'Milliseconds',
];

const isLocalTime = (value) =>
  typeof value === 'string' && /T[\d:.]+$/.test(value);

function speak(language) {
  Object.defineProperties(navigator, {
    language: { get: () => language },
    languages: { get: () => [language] },
  });
}

function openSolution() {
  const label = showSolutionLabel(locale);
  const search = setInterval(() => {
    const button = [...document.querySelectorAll('button')].find(
      ({ textContent }) => textContent.trim() === label,
    );
    if (!button) return;
    clearInterval(search);
    button.click();
  }, 200);
}

answerNativeCalls();
answerRequests();
standStill();
speak(BROWSER_LOCALE[locale]);
moveOnWithTap();
Math.random = () => FIRST_GREETING_PICK;
history.replaceState(null, '', screen.path);
if (screen.opensSolution) openSolution();
