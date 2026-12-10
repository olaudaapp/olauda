/*
 * Renders the Google Play phone screenshots into `store/play/phone/<locale>/`:
 * the real app, served by Vite with a made-up class (`demoClass.mjs`) answering
 * in place of the API, framed with a headline (`frame.mjs`).
 *
 *   pnpm store:screenshots [locale,…]
 *
 * Needs Playwright with Chromium where Node finds it (for example
 * `npm i -g playwright && npx playwright install chromium`); it is no
 * dependency of the app.
 */
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import {
  BREAK_NOW,
  GROUP,
  GROUP_PICTURE_URL,
  LOCALES,
  NOW,
  id,
  readLocale,
  respond,
} from './demoClass.mjs';
import { CAPTIONS, HEIGHT, WIDTH, frameHtml } from './frame.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');

const CLIENT_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = new URL('../../store/play/phone/', import.meta.url);
const GROUP_PICTURE = new URL('./groupPicture.svg', import.meta.url);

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

/** Each screen, and when it is shown. */
const SCREENS = [
  { name: 'home', path: `/groups/${GROUP}/home` },
  { name: 'tasks', path: `/groups/${GROUP}/tasks` },
  // In a break, so the marker of the present time sits between two lessons.
  { name: 'schedule', path: `/groups/${GROUP}/schedule`, time: BREAK_NOW },
  {
    name: 'solution',
    path: `/groups/${GROUP}/tasks/${id(1001)}`,
    opensSolution: true,
  },
];

// The tab bar of a phone with a gesture bar: as far from the bottom as from the
// sides, so its corners share their centre with the screen's (see
// `--tab-bar-margin`). A browser has no such safe area, so it is set here.
const DEVICE_SAFE_AREA_CSS =
  '[class*="z-(--z-tab-bar)"] { padding-bottom: var(--tab-bar-margin) !important; }';

// The home tagline is picked with Math.random; this one counts down to the
// holidays, at the same place in every language.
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

/** The holiday countdown as the home page shows it, up to its number of days. */
function countdownTaglineStart(locale) {
  const plural = readLocale(locale, 'home').taglines[
    HOLIDAY_COUNTDOWN_TAGLINE
  ].split('|')[1];
  return plural.slice(0, plural.indexOf('{count}')).trim();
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
  const taglineCount = readLocale(locale, 'home').taglines.length;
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
      pick: (HOLIDAY_COUNTDOWN_TAGLINE + 0.5) / taglineCount,
      css: DEVICE_SAFE_AREA_CSS,
    },
  );
  await page.route(isApiRequest, (route) => answerApi(route, locale));
  await page.route(
    (url) => new URL(url).pathname === GROUP_PICTURE_URL,
    async (route) =>
      route.fulfill({
        contentType: 'image/svg+xml',
        body: await readFile(GROUP_PICTURE),
      }),
  );

  const captures = new Map();
  for (const screen of SCREENS) {
    await page.clock.setFixedTime(new Date(screen.time ?? NOW));
    await page.goto(baseUrl + screen.path);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(SETTLE_MS);
    if (screen.name === 'home') {
      await page
        .getByText(countdownTaglineStart(locale))
        .waitFor({ timeout: 2000 });
    }
    if (screen.opensSolution) {
      const label = readLocale(locale, 'tasks').actions.show_solution;
      await page.getByRole('button', { name: label }).click();
      await page.waitForTimeout(SETTLE_MS);
    }
    captures.set(screen.name, {
      screen: {
        image: await page.screenshot(),
        ...PHONE_VIEWPORT,
        ...(await screenGeometry(page)),
      },
    });
  }
  await context.close();
  return captures;
}

async function frame(page, headline, { screen }) {
  await page.setContent(frameHtml(headline, screen));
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
      const captures = await captureApp(browser, baseUrl, locale);
      const dir = new URL(`${locale}/`, OUT);
      await mkdir(dir, { recursive: true });
      for (const [index, screen] of SCREENS.entries()) {
        const graphic = await frame(
          framePage,
          CAPTIONS[screen.name][locale],
          captures.get(screen.name),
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
