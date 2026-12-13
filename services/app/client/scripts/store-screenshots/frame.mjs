/*
 * The store graphic: a headline over the app's screen in a thin bezel.
 * Headlines follow docs/style-guide.md like any text in the app, and each fits
 * on two lines.
 */
import { readFileSync } from 'node:fs';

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

// App Store Connect's medium Dynamic Island iPhone and 13-inch iPad slots.
export const APP_STORE = [
  {
    directory: 'app-store/iphone',
    compactDemo: true,
    viewport: { width: 402, height: 874 },
    deviceScaleFactor: 3,
    canvas: { width: 1206, height: 2622 },
    screenWidth: 920,
    bezel: 20,
    headline: { size: 84, top: 150, side: 90, gap: 86 },
  },
  {
    directory: 'app-store/ipad',
    expandSidebar: true,
    viewport: { width: 1032, height: 1376 },
    deviceScaleFactor: 2,
    canvas: { width: 2064, height: 2752 },
    screenWidth: 1596,
    bezel: 28,
    headline: { size: 116, top: 116, side: 300, gap: 76 },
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
