/*
 * The store graphic: a headline over the app's screen in a thin bezel.
 * Headlines follow docs/style-guide.md like any text in the app, and each fits
 * on two lines.
 */
import { readFileSync } from 'node:fs';

const FONTS = new URL('../../src/assets/fonts/', import.meta.url);
const NBSP = '\u00a0';

// Google Play takes 9:16 phone screenshots; 1080 px wide is the size it recommends.
export const WIDTH = 1080;
export const HEIGHT = 1920;

const SCREEN_WIDTH = 694;
const BEZEL = 15;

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

/**
 * @param {string} headline
 * @param {{ image: Buffer, width: number, height: number, cornerRadius: number, topInset: number }} screen
 *   The screenshot, its size in CSS pixels, the radius of the screen's
 *   corners, and the room above the app where a phone has its status bar.
 */
export function frameHtml(headline, screen) {
  const scale = SCREEN_WIDTH / screen.width;
  const radius = screen.cornerRadius * scale;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  ${FONT_FACES}
  * { box-sizing: border-box; margin: 0; }
  body {
    width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; position: relative;
    background: ${BACKGROUND};
    font-family: 'Inter', sans-serif; color: #000;
  }
  h1 {
    padding: 140px 80px 0; text-align: center; text-wrap: balance;
    font: 700 76px/1.06 'Satoshi'; letter-spacing: -0.025em;
    /* Two lines, so the screen sits at the same place in every graphic. */
    min-height: ${140 + 162}px; display: flex; align-items: center; justify-content: center;
  }
  .bezel {
    margin: 64px auto 0; width: ${SCREEN_WIDTH + 2 * BEZEL}px; padding: ${BEZEL}px;
    /* One centre for the bezel's, the screen's and the tab bar's corners. */
    border-radius: ${radius + BEZEL}px;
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
  <h1>${headline}</h1>
  <div class="bezel"><div class="screen"><img src="${dataUrl(screen.image)}"></div></div>
  </body></html>`;
}

const dataUrl = (png) => `data:image/png;base64,${png.toString('base64')}`;
