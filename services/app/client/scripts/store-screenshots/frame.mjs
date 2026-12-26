/*
 * The store graphic: a headline over the app's screen, on Google Play in a
 * thin bezel, on the App Store in Apple's own on plain white. Apple's bezels
 * are shown as they are: whole, upright, without a shadow (App Store marketing
 * guidelines).
 * Headlines follow docs/style-guide.md like any text in the app, and each fits
 * on two lines.
 */
import { readFileSync } from 'node:fs';
import { NOW } from './demoClass.mjs';
import { BROWSER_LOCALE, TIME_ZONE } from './screens.mjs';

const FONTS = new URL('../../src/assets/fonts/', import.meta.url);
const APPLE = new URL('../../store/apple/', import.meta.url);
const NBSP = '\u00a0';

// Capture the responsive app in CSS pixels, then compose at store resolution.
export const PLAY_PHONE = {
  directory: 'play/phone',
  viewport: { width: 412, height: 800 },
  deviceScaleFactor: 3,
  canvas: { width: 1080, height: 1920 },
  screenWidth: 694,
  bezel: 15,
  headline: { size: 76, top: 140, side: 80, gap: 64 },
};

// What iOS puts beside the time on an iPhone with reception, in points: the
// simulator has none and shows the hour of the place it runs in. Both are
// drawn over its captures as Apple's own images have them.
const TIME = '9:41';
const PHONE_STATUS_BAR = {
  font: 'SF-Pro-Text-Semibold.otf',
  draw: () => `
    <rect x="60" y="22" width="45" height="21" fill="#fff"/>
    <text x="81.8" y="38.6" font-size="18" letter-spacing="-.5">${TIME}</text>
    <rect x="276" y="34" width="22.5" height="7" fill="#fff"/>
    ${[4.2, 6.6, 9.3, 12.3].map((height, index) => `<rect x="${277.1 + index * 5.67}" y="${39 - height}" width="3.5" height="${height}" rx="1.1"/>`).join('')}`,
};
const DUO_STATUS_BAR = {
  font: 'SF-Pro-Rounded-Bold.otf',
  draw: () => `
    <rect x="880" y="32" width="45" height="16" fill="#fff"/>
    <text x="902.7" y="45.6" font-size="16" letter-spacing=".3">${TIME}</text>
    <circle cx="893.4" cy="93.7" r="2.1"/><circle cx="899.7" cy="96.3" r="2.1"/>
    <circle cx="906.7" cy="96.3" r="2.1"/><circle cx="913" cy="93.7" r="2.1"/>`,
};

// An iPad writes the date as well, and the half of the day where a clock has
// twelve hours.
const IPAD_STATUS_BAR = {
  font: 'SF-Pro-Text-Medium.otf',
  draw: (locale) => `
    <rect x="20" y="6" width="260" height="20" fill="#fff"/>
    <text x="25.2" y="20.9" font-size="14" letter-spacing="-.14" style="text-anchor: start">${TIME}${locale === 'en' ? '\u202fAM' : ''}<tspan dx="12">${statusBarDate(locale)}</tspan></text>`,
};

function statusBarDate(locale) {
  const date = new Intl.DateTimeFormat(BROWSER_LOCALE[locale], {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: TIME_ZONE,
  }).format(new Date(NOW));
  return (
    date.charAt(0).toLocaleUpperCase(locale) + date.slice(1).replace(',', '')
  );
}

// App Store Connect's slots for the iPhone with Dynamic Island (medium
// display), iPhone Duo (inner display) and the 13-inch iPad. The screens are
// the app's own, captured on a `simulator` of the bezel's device, and fill the
// bezel's hole pixel for pixel.
export const APP_STORE = [
  {
    name: 'iphone',
    directory: 'app-store/iphone',
    simulator: { model: 'iPhone 18 Pro', system: 'iOS 27.0' },
    statusBar: PHONE_STATUS_BAR,
    viewport: { width: 402, height: 874 },
    deviceScaleFactor: 3,
    canvas: { width: 1206, height: 2622 },
    bezel: {
      file: 'iPhone 18 Pro - Black - Portrait.png',
      width: 1350,
      height: 2760,
      screen: { left: 72, top: 69, radius: 150 },
      scale: 0.79,
      bottom: 60,
    },
    headline: { size: 88, top: 130, side: 80 },
  },
  {
    name: 'iphone-duo',
    directory: 'app-store/iphone-duo',
    simulator: {
      model: 'iPhone Duo',
      system: 'iOS 27.1',
      // Open, its inner display is wider than it is tall.
      options: ['--fold-state=unfolded'],
    },
    statusBar: DUO_STATUS_BAR,
    viewport: { width: 951, height: 669 },
    deviceScaleFactor: 3,
    canvas: { width: 2853, height: 2007 },
    bezel: {
      file: 'iPhone Duo - Night Sky - Inner Open Landscape.png',
      width: 3093,
      height: 2247,
      screen: { left: 120, top: 120, radius: 130 },
      scale: 0.75,
      bottom: 40,
    },
    headline: { size: 120, top: 100, side: 160, lines: 1 },
  },
  {
    name: 'ipad',
    directory: 'app-store/ipad',
    simulator: {
      model: 'iPad Pro 13-inch (M4)',
      system: 'iOS 27.0',
      options: ['--orientation=landscape'],
    },
    statusBar: IPAD_STATUS_BAR,
    viewport: { width: 1376, height: 1032 },
    deviceScaleFactor: 2,
    canvas: { width: 2752, height: 2064 },
    bezel: {
      // The M5's, whose case is the M4's.
      file: 'iPad Pro (M5) 13 - Space Black - Landscape.png',
      width: 3000,
      height: 2300,
      screen: { left: 124, top: 118, radius: 56 },
      scale: 0.745,
      bottom: 45,
    },
    headline: { size: 120, top: 95, side: 160, lines: 1 },
  },
];

/** Where `capture.mjs` leaves a simulator's screen. */
export const captureFile = (device, locale, screen) =>
  new URL(
    `../../store/captures/${device.name}/${locale}/${screen.name}.png`,
    import.meta.url,
  );

export const CAPTIONS = {
  home: {
    de: 'Dein Schultag auf einen Blick.',
    en: 'Your school day at a glance.',
    es: 'Tu día de clases de un vistazo.',
    fr: 'Ta journée de cours en un coup d’œil.',
    tr: 'Okul günün tek bakışta.',
  },
  tasks: {
    de: 'Für alle eingetragen. Für dich abgehakt.',
    en: 'Shared by the class. Checked off by you.',
    es: 'Anotadas para todos. Completadas por ti.',
    fr: 'Notées pour la classe. Cochées par toi.',
    tr: 'Herkes için eklenir. Sen işaretlersin.',
  },
  schedule: {
    de: 'Jede Planänderung direkt im Plan.',
    en: 'Every change, right in your schedule.',
    es: 'Cada cambio, directo en tu horario.',
    fr: 'Chaque changement, aussitôt dans l’horaire.',
    tr: 'Her değişiklik anında programında.',
  },
  solution: {
    de: 'Festgefahren? Die Lösung Schritt für Schritt.',
    en: `Stuck? See${NBSP}it${NBSP}solved step by step.`,
    es: '¿Te trabaste? Resuelto paso a paso.',
    fr: `Ça coince${NBSP}? La${NBSP}solution pas à pas.`,
    tr: `Takıldın mı? Adım${NBSP}adım çözüm.`,
  },
};

// The app's own faces, with their unicode ranges, and their files inlined.
const FONT_FACES = readFileSync(
  new URL('../css/fonts.css', FONTS),
  'utf8',
).replace(
  /url\('@\/assets\/fonts\/([\w-]+\.woff2)'\)/g,
  (_, file) =>
    `url(data:font/woff2;base64,${readFileSync(new URL(file, FONTS)).toString('base64')})`,
);

// Blue rising from the bottom, its strength the square of the height it has
// left behind, so it fades out softly towards the headline.
const BACKGROUND_TOP = 'oklch(0.974 0 0)';
const BACKGROUND_BOTTOM = 'oklch(0.9 0.04 262)';
const BACKGROUND_STOPS = 12;
const BACKGROUND = `linear-gradient(180deg, ${Array.from(
  { length: BACKGROUND_STOPS + 1 },
  (_, index) => {
    const depth = index / BACKGROUND_STOPS;
    const blue = (depth * depth * 100).toFixed(2);
    return `color-mix(in oklab, ${BACKGROUND_BOTTOM} ${blue}%, ${BACKGROUND_TOP}) ${(depth * 100).toFixed(2)}%`;
  },
).join(', ')})`;

/** A file from Apple's design resources, which may not be passed on in git. */
function appleResource(name) {
  try {
    return readFileSync(new URL(name, APPLE));
  } catch {
    throw new Error(
      `store/apple/${name} is missing. Take the bezels from https://developer.apple.com/design/resources/#product-bezels and SF Pro from https://developer.apple.com/fonts/`,
    );
  }
}

const statusBarFont = ({ font }) =>
  `@font-face { font-family: 'Status Bar'; src: url(data:font/otf;base64,${appleResource(font).toString('base64')}); }`;

export function productFrameHtml(headline, screen, device, locale) {
  const { canvas, viewport, deviceScaleFactor, bezel, statusBar } = device;
  const { size, top, side, lines = 2 } = device.headline;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  ${FONT_FACES}
  ${statusBarFont(statusBar)}
  * { box-sizing: border-box; margin: 0; }
  body {
    width: ${canvas.width}px; height: ${canvas.height}px; overflow: hidden; position: relative;
    background: #fff; color: #000;
  }
  h1 {
    padding: ${top}px ${side}px 0; text-align: center; text-wrap: balance;
    font: 700 ${size}px/1.06 'Satoshi'; letter-spacing: -0.025em;
    /* A fixed height, so the device sits at the same place in every graphic. */
    height: calc(${top}px + ${lines}lh); display: grid; align-items: center;
  }
  .device {
    position: absolute; left: 50%; bottom: ${bezel.bottom}px;
    width: ${bezel.width}px; height: ${bezel.height}px;
    transform: translateX(-50%) scale(${bezel.scale}); transform-origin: bottom;
  }
  .device > * { position: absolute; display: block; }
  .device text { font-family: 'Status Bar'; text-anchor: middle; }
  .screen {
    left: ${bezel.screen.left}px; top: ${bezel.screen.top}px;
    width: ${viewport.width * deviceScaleFactor}px; height: ${viewport.height * deviceScaleFactor}px;
    border-radius: ${bezel.screen.radius}px;
  }
  .bezel { inset: 0; }
  </style></head><body>
  <h1><span>${headline}</span></h1>
  <div class="device">
    <img class="screen" src="${dataUrl(screen.image)}">
    <svg class="screen" viewBox="0 0 ${viewport.width} ${viewport.height}">${statusBar.draw(locale)}</svg>
    <img class="bezel" src="${dataUrl(appleResource(bezel.file))}">
  </div>
  </body></html>`;
}

export function frameHtml(headline, screen, device) {
  const { canvas, viewport, screenWidth, bezel } = device;
  const { size, top, side, gap } = device.headline;
  const scale = screenWidth / viewport.width;
  const radius = screen.cornerRadius * scale;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  ${FONT_FACES}
  * { box-sizing: border-box; margin: 0; }
  body {
    width: ${canvas.width}px; height: ${canvas.height}px; overflow: hidden; position: relative;
    background: ${BACKGROUND};
    font-family: 'Inter', sans-serif; color: #000;
  }
  h1 {
    padding: ${top}px ${side}px 0; text-align: center; text-wrap: balance;
    font: 700 ${size}px/1.06 'Satoshi'; letter-spacing: -0.025em;
    /* Two lines, so the screen sits at the same place in every graphic. */
    height: calc(${top}px + 2lh); display: grid; align-items: center;
  }
  .bezel {
    margin: ${gap}px auto 0; width: ${screenWidth + 2 * bezel}px; padding: ${bezel}px;
    /* One centre for the bezel's, the screen's and the tab bar's corners. */
    border-radius: ${radius + bezel}px;
    background: linear-gradient(160deg, oklch(1 0 0 / 40%), oklch(0.9 0.01 262 / 25%));
    box-shadow:
      inset 0 0 0 1.5px oklch(0 0 0 / 5%),
      0 60px 140px -40px oklch(0.25 0.08 262 / 22%),
      0 20px 60px -20px oklch(0 0 0 / 8%);
  }
  .screen {
    overflow: hidden; border-radius: ${radius}px; background: #fff;
    box-shadow: 0 0 0 1px oklch(0 0 0 / 10%);
    padding-top: ${screen.topInset * scale}px;
  }
  .screen img { display: block; width: 100%; }
  </style></head><body>
  <h1><span>${headline}</span></h1>
  <div class="bezel"><div class="screen"><img src="${dataUrl(screen.image)}"></div></div>
  </body></html>`;
}

const dataUrl = (png) => `data:image/png;base64,${png.toString('base64')}`;
