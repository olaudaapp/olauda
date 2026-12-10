/*
 * Renders the Google Play phone screenshots into `store/play/phone/<locale>/`:
 * the real app, served by Vite with a made-up class (`demoClass.mjs`) answering
 * in place of the API, framed with a caption (`frame.mjs`).
 *
 *   pnpm store:screenshots [locale,…]
 *
 * Needs Playwright with Chromium where Node finds it (for example
 * `npm i -g playwright && npx playwright install chromium`); it is no
 * dependency of the app.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { GROUP, LOCALES, NOW, id, readLocale, respond } from './demoClass.mjs';
import { CAPTIONS, HEIGHT, WIDTH, frameHtml } from './frame.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');

const CLIENT_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = new URL('../../store/play/phone/', import.meta.url);

// Matches the place `NOW` is set in.
const TIME_ZONE = 'Europe/Berlin';
const BROWSER_LOCALE = {
  de: 'de-DE',
  en: 'en-US',
  es: 'es-PE',
  fr: 'fr-FR',
  tr: 'tr-TR',
};

// A common Android phone's width in CSS pixels, at 3x for a sharp frame.
const PHONE_VIEWPORT = { width: 412, height: 800 };

const SCREENS = [
  { name: 'home', path: `/groups/${GROUP}/home` },
  { name: 'tasks', path: `/groups/${GROUP}/tasks` },
  { name: 'schedule', path: `/groups/${GROUP}/schedule` },
  {
    name: 'solution',
    path: `/groups/${GROUP}/tasks/${id(1001)}`,
    opensSolution: true,
  },
];

// The home tagline is picked with Math.random; this picks the second one,
// which counts down to the holidays in every language.
const TAGLINE_COUNT = 126;
const HOLIDAY_COUNTDOWN_TAGLINE = 1;

// Lets every request settle and every entrance animation finish.
const SETTLE_MS = 1200;

const isApiRequest = (url) => new URL(url).pathname.startsWith('/api/');

async function answerApi(route, locale) {
  const request = route.request();
  const url = new URL(request.url());
  const path = url.pathname.slice('/api'.length);
  // Live updates stay quiet: nothing changes while the screenshot is taken.
  if (path.startsWith('/events')) {
    return route.fulfill({
      status: 200,
      contentType: 'application/x-ndjson',
      body: '',
    });
  }
  const answer = respond(request.method(), path, url.searchParams, locale);
  if (!answer)
    return route.fulfill({ status: 404, json: { error: 'not in the demo' } });
  if (answer.body === null) return route.fulfill({ status: 204 });
  return route.fulfill({ status: 200, json: answer.body });
}

async function captureApp(browser, baseUrl, locale) {
  const context = await browser.newContext({
    viewport: PHONE_VIEWPORT,
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    locale: BROWSER_LOCALE[locale],
    timezoneId: TIME_ZONE,
    colorScheme: 'light',
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(NOW));
  await page.addInitScript(
    (pick) => (Math.random = () => pick),
    (HOLIDAY_COUNTDOWN_TAGLINE + 0.5) / TAGLINE_COUNT,
  );
  await page.route(isApiRequest, (route) => answerApi(route, locale));

  const screenshots = new Map();
  for (const screen of SCREENS) {
    await page.goto(baseUrl + screen.path);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(SETTLE_MS);
    if (screen.opensSolution) {
      const label = readLocale(locale, 'tasks').actions.show_solution;
      await page.getByRole('button', { name: label }).click();
      await page.waitForTimeout(SETTLE_MS);
    }
    screenshots.set(screen.name, await page.screenshot());
  }
  await context.close();
  return screenshots;
}

async function frame(page, caption, screenshot) {
  await page.setContent(frameHtml(caption, screenshot));
  await page.evaluate(() => document.fonts.ready);
  return page.screenshot();
}

async function main() {
  const locales = process.argv[2]?.split(',') ?? LOCALES;
  process.env.VITE_API_URL = '/api';
  const server = await createServer({
    root: CLIENT_ROOT,
    server: { port: 5190 },
    logLevel: 'warn',
  });
  await server.listen();
  const baseUrl = server.resolvedUrls.local[0].replace(/\/$/, '');
  const browser = await chromium.launch();
  try {
    const framePage = await browser.newPage({
      viewport: { width: WIDTH, height: HEIGHT },
    });
    for (const locale of locales) {
      const screenshots = await captureApp(browser, baseUrl, locale);
      const dir = new URL(`${locale}/`, OUT);
      await mkdir(dir, { recursive: true });
      for (const [index, screen] of SCREENS.entries()) {
        const graphic = await frame(
          framePage,
          CAPTIONS[screen.name][locale],
          screenshots.get(screen.name),
        );
        const file = new URL(`${index + 1}-${screen.name}.png`, dir);
        await writeFile(file, graphic);
        console.log(fileURLToPath(file));
      }
    }
  } finally {
    await browser.close();
    await server.close();
  }
}

await main();
