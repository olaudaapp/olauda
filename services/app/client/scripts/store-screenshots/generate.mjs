/*
 * Renders store screenshots into `store/<store>/<device>/<locale>/`:
 * the real app with a made-up class (`demoClass.mjs`) answering in place of the
 * API, framed with a headline (`frame.mjs`).
 *
 *   pnpm store:screenshots [locale,…]   Google Play phone
 *   pnpm store:app-store [locale,…]     App Store iPhone, iPhone Duo and iPad,
 *                                       or one of them with --device=<name>
 *
 * Google Play's show the app in a browser, served by Vite. The App Store's show
 * the iOS app, which `capture.mjs` captures first, in Apple's product bezels.
 * Those and SF Pro come from Apple's design resources and stay out of git: put
 * the files `frame.mjs` names into `store/apple/`.
 *
 * Needs Playwright with Chromium where Node finds it (for example
 * `npm i -g playwright && npx playwright install chromium`); it is no
 * dependency of the app. Set PLAYWRIGHT_CHANNEL=chrome (or msedge) to use the
 * installed browser.
 */
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createServer } from 'vite';
import {
  API_PATH,
  AUTH_PATH,
  GROUP_PICTURE_URL,
  LOCALES,
  respond,
} from './demoClass.mjs';
import {
  APP_STORE,
  CAPTIONS,
  PLAY_PHONE,
  captureFile,
  frameHtml,
  productFrameHtml,
} from './frame.mjs';
import {
  BROWSER_LOCALE,
  FIRST_GREETING_PICK,
  SCREENS,
  TIME_ZONE,
  showSolutionLabel,
} from './screens.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');

const CLIENT_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = new URL('../../store/', import.meta.url);
const GROUP_PICTURE = new URL('./groupPicture.jpg', import.meta.url);

// The tab bar of a phone with a gesture bar: as far from the bottom as from the
// sides, so its corners share their centre with the screen's (see
// `--tab-bar-margin`). A browser has no such safe area, so it is set here.
const DEVICE_SAFE_AREA_CSS =
  '[class*="z-(--z-tab-bar)"] { padding-bottom: var(--tab-bar-margin) !important; }';

// Lets every request settle and every entrance animation finish.
const SETTLE_MS = 1200;

const isApiRequest = (url) => new URL(url).pathname.startsWith(`${API_PATH}/`);

async function answerApi(route, locale) {
  const request = route.request();
  const url = new URL(request.url());
  const path = url.pathname.slice(API_PATH.length);
  // Live updates stay quiet: nothing changes while the screenshot is taken.
  if (path.startsWith('/events')) {
    return route.fulfill({
      status: 200,
      contentType: 'application/x-ndjson',
      body: '',
    });
  }
  const answer = respond(request.method(), path, url.searchParams, locale, {
    compactDemo: true,
  });
  if (!answer)
    return route.fulfill({ status: 404, json: { error: 'not in the demo' } });
  if (answer.body === null) return route.fulfill({ status: 204 });
  return route.fulfill({ status: 200, json: answer.body });
}

/**
 * How the screen is cut around the app: corners that share their centre with
 * the tab bar's, and room above the header, in place of a status bar, that
 * leaves the header's pictures as far from the top as the tab bar is from the
 * bottom.
 */
async function screenGeometry(page) {
  const measured = await page.evaluate(() => {
    const wrapper = document.querySelector('[class*="z-(--z-tab-bar)"]');
    const capsule = [...wrapper.querySelectorAll('.rounded-full')]
      .map((element) => element.getBoundingClientRect())
      .reduce((widest, rect) => (rect.width > widest.width ? rect : widest));
    const pictures = [...document.querySelectorAll('header .rounded-full')]
      .map((element) => element.getBoundingClientRect())
      .filter(
        (rect) => rect.width > 0 && Math.abs(rect.width - rect.height) < 1,
      );
    return {
      side: capsule.left,
      bottom: window.innerHeight - capsule.bottom,
      radius: capsule.height / 2,
      picturesTop: Math.min(...pictures.map((rect) => rect.top)),
    };
  });
  if (Math.abs(measured.side - measured.bottom) > 0.5) {
    throw new Error(
      `The tab bar is ${measured.side}px from the sides but ${measured.bottom}px from the bottom`,
    );
  }
  if (!Number.isFinite(measured.picturesTop)) {
    throw new Error('The header shows no pictures to align');
  }
  return {
    cornerRadius: measured.side + measured.radius,
    topInset: Math.max(0, measured.bottom - measured.picturesTop),
  };
}

/** Frames what `capture.mjs` captured on the device's simulator. */
async function frameCaptures(locale, device, framePage) {
  for (const screen of SCREENS) {
    const image = await readFile(captureFile(device, locale, screen));
    await writeGraphic(framePage, { image }, screen, locale, device);
  }
}

/** Captures the app in the browser and frames it. */
async function captureApp(browser, baseUrl, locale, device, framePage) {
  const context = await browser.newContext({
    viewport: device.viewport,
    deviceScaleFactor: device.deviceScaleFactor,
    isMobile: true,
    hasTouch: true,
    locale: BROWSER_LOCALE[locale],
    timezoneId: TIME_ZONE,
    colorScheme: 'light',
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  await page.addInitScript(
    ({ pick, css }) => {
      Math.random = () => pick;
      document.addEventListener('DOMContentLoaded', () => {
        const style = document.createElement('style');
        style.textContent = css;
        document.head.append(style);
      });
    },
    {
      pick: FIRST_GREETING_PICK,
      css: DEVICE_SAFE_AREA_CSS,
    },
  );
  await page.route(isApiRequest, (route) => answerApi(route, locale));
  await page.route(
    (url) => new URL(url).pathname === GROUP_PICTURE_URL,
    async (route) =>
      route.fulfill({
        contentType: 'image/jpeg',
        body: await readFile(GROUP_PICTURE),
      }),
  );

  for (const screen of SCREENS) {
    await page.clock.setFixedTime(new Date(screen.time));
    await page.goto(baseUrl + screen.path);
    await page
      .locator('#initial-loading-screen')
      .waitFor({ state: 'detached' });
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(SETTLE_MS);
    if (screen.opensSolution) {
      await page
        .getByRole('button', { name: showSolutionLabel(locale) })
        .click();
      await page.waitForTimeout(SETTLE_MS);
    }
    await page.waitForFunction(() => {
      const bar = document.querySelector('[class*="z-(--z-loading)"]');
      return !bar || getComputedStyle(bar).opacity === '0';
    });
    const capture = {
      image: await page.screenshot(),
      ...(await screenGeometry(page)),
    };
    await writeGraphic(framePage, capture, screen, locale, device);
  }
  await context.close();
}

async function writeGraphic(framePage, capture, screen, locale, device) {
  const dir = new URL(`${device.directory}/${locale}/`, OUT);
  await mkdir(dir, { recursive: true });
  const file = new URL(
    `${SCREENS.indexOf(screen) + 1}-${screen.name}.png`,
    dir,
  );
  const headline = CAPTIONS[screen.name][locale];
  await writeFile(
    file,
    await frame(framePage, headline, capture, device, locale),
  );
  console.log(fileURLToPath(file));
}

async function frame(page, headline, screen, device, locale) {
  const html = APP_STORE.includes(device) ? productFrameHtml : frameHtml;
  await page.setContent(html(headline, screen, device, locale));
  await page.evaluate(async (lines) => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((image) => image.decode()));
    const text = document.querySelector('h1 span');
    const lineHeight = parseFloat(getComputedStyle(text).lineHeight);
    if (text.offsetHeight > Math.ceil(lines * lineHeight)) {
      throw new Error(`Headline exceeds ${lines} lines: ${text.textContent}`);
    }
    const device = document.querySelector('.bezel').getBoundingClientRect();
    if (device.bottom > innerHeight || device.left < 0) {
      throw new Error('The device extends past the frame');
    }
  }, device.headline.lines ?? 2);
  return page.screenshot();
}

async function main() {
  const { values, positionals } = parseArgs({
    options: {
      'app-store': { type: 'boolean' },
      device: { type: 'string', multiple: true },
    },
    allowPositionals: true,
  });
  const devices = values['app-store']
    ? APP_STORE.filter(({ name }) => values.device?.includes(name) ?? true)
    : [PLAY_PHONE];
  const locales = positionals[0]?.split(',') ?? LOCALES;
  if (
    positionals.length > 1 ||
    locales.some((locale) => !LOCALES.includes(locale))
  ) {
    throw new Error(
      `Expected a comma-separated selection of ${LOCALES.join(',')}`,
    );
  }
  const browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL,
  });
  const server = values['app-store'] ? null : await serveApp();
  const baseUrl = server?.resolvedUrls.local[0].replace(/\/$/, '');
  try {
    await Promise.all(
      devices.map(async (device) => {
        const framePage = await browser.newPage({ viewport: device.canvas });
        for (const locale of locales) {
          if (device.simulator) await frameCaptures(locale, device, framePage);
          else await captureApp(browser, baseUrl, locale, device, framePage);
        }
        await framePage.close();
      }),
    );
  } finally {
    await browser.close();
    await server?.close();
  }
}

async function serveApp() {
  process.env.VITE_API_URL = API_PATH;
  process.env.VITE_AUTH_URL = AUTH_PATH;
  const server = await createServer({
    root: CLIENT_ROOT,
    // Of its own, so a running development server keeps its cache.
    cacheDir: 'node_modules/.vite-store-screenshots',
    server: { host: '127.0.0.1', port: 5190, hmr: false },
    logLevel: 'warn',
  });
  return server.listen();
}

await main();
