/*
 * The store graphic: a headline over the app's screen, on Google Play in a
 * thin bezel, on the App Store in Apple's own on plain white. Apple's bezels
 * are shown as they are: whole, upright, without a shadow (App Store marketing
 * guidelines).
 * Headlines follow docs/style-guide.md like any text in the app, and each fits
 * on two lines.
 */
import { readFileSync } from 'node:fs';
import { appleResource } from './iosApp.mjs';

const FONTS = new URL('../../src/assets/fonts/', import.meta.url);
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

// App Store Connect's slots for the iPhone with Dynamic Island (medium
// display), iPhone Duo (inner display) and the 13-inch iPad. Each screen fills
// the hole of Apple's bezel pixel for pixel. Insets and the tab bar are in
// points, as iOS has them on the device. Open and held sideways, iPhone Duo
// has the status bar and the tab bar in one column at its right edge.
export const APP_STORE = [
  {
    directory: 'app-store/iphone',
    isIos: true,
    compactDemo: true,
    compactHome: true,
    viewport: { width: 402, height: 874 },
    deviceScaleFactor: 3,
    safeArea: { top: 62, right: 0, bottom: 34, left: 0 },
    statusBar: 'iphone',
    tabBar: { width: 360, bottom: 21, pill: 98 },
    homeIndicator: 144,
    canvas: { width: 1206, height: 2622 },
    bezel: {
      file: 'iPhone 16 Pro - Black Titanium - Portrait.png',
      width: 1350,
      height: 2760,
      screen: { left: 72, top: 69, radius: 150 },
      scale: 0.79,
      bottom: 60,
    },
    headline: { size: 88, top: 130, side: 80 },
  },
  {
    directory: 'app-store/iphone-duo',
    isIos: true,
    compactDemo: true,
    compactHome: true,
    viewport: { width: 951, height: 669 },
    deviceScaleFactor: 3,
    safeArea: { top: 0, right: 84, bottom: 34, left: 0 },
    statusBar: 'duo',
    tabBar: { vertical: true, bottom: 24 },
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
    // The 11-inch one: upright, it shows the tab bar, the 13-inch the sidebar.
    directory: 'app-store/ipad',
    isIos: true,
    viewport: { width: 834, height: 1210 },
    deviceScaleFactor: 2,
    safeArea: { top: 32, right: 0, bottom: 25, left: 0 },
    statusBar: 'ipad',
    tabBar: { width: 324, bottom: 20, pill: 91 },
    homeIndicator: 256,
    canvas: { width: 2064, height: 2752 },
    bezel: {
      file: 'iPad Pro (M5) 11 - Space Black - Portrait.png',
      width: 1880,
      height: 2640,
      screen: { left: 106, top: 110, radius: 50 },
      scale: 0.86,
      bottom: 60,
    },
    headline: { size: 116, top: 120, side: 120 },
  },
];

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
    en: 'Stuck? See it solved step by step.',
    es: '¿Te trabaste? Resuelto paso a paso.',
    fr: `Ça coince${NBSP}? La solution pas à pas.`,
    tr: 'Takıldın mı? Adım adım çözüm.',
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

export function productFrameHtml(headline, screen, device) {
  const { canvas, viewport, deviceScaleFactor, bezel } = device;
  const { size, top, side, lines = 2 } = device.headline;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  ${FONT_FACES}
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
  .device img { position: absolute; display: block; }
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
