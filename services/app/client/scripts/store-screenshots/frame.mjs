/*
 * The store graphic: a headline over the app's screen, which floats in a thin
 * bezel on a dark stage, with one part of it lifted out towards the viewer.
 * Headlines follow docs/style-guide.md like any text in the app, and each fits
 * on two lines.
 */
import { readFileSync } from 'node:fs';

const FONTS = new URL('../../src/assets/fonts/', import.meta.url);
const NBSP = '\u00a0';

// Google Play takes 9:16 phone screenshots; 1080 px wide is the size it recommends.
export const WIDTH = 1080;
export const HEIGHT = 1920;

const SCREEN_WIDTH = 700;
const SCREEN_BOTTOM = 92;
const BEZEL = 16;
// How much larger the lifted band is than the screen it comes out of.
const LIFT_SCALE = 1.1;
const LIFT_RADIUS = 18;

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

/**
 * @param {string} headline
 * @param {{ image: Buffer, width: number, height: number, cornerRadius: number }} screen
 *   The screenshot, its size in CSS pixels, and the radius of the screen's
 *   corners, which share their centre with the tab bar's.
 * @param {{ image: Buffer, x: number, y: number, width: number, height: number }} [lifted]
 *   A band of the screen, and where it sits in CSS pixels.
 */
export function frameHtml(headline, screen, lifted) {
  const scale = SCREEN_WIDTH / screen.width;
  const screenHeight = screen.height * scale;
  const radius = screen.cornerRadius * scale;
  const top = HEIGHT - SCREEN_BOTTOM - screenHeight - BEZEL;
  const left = (WIDTH - SCREEN_WIDTH) / 2 - BEZEL;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  ${FONT_FACES}
  * { box-sizing: border-box; margin: 0; }
  body {
    width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; position: relative;
    background:
      radial-gradient(1100px 760px at 50% 18%, oklch(0.42 0.16 262 / 75%), transparent 70%),
      radial-gradient(900px 700px at 85% 100%, oklch(0.45 0.17 300 / 40%), transparent 70%),
      oklch(0.15 0.025 262);
    font-family: 'Inter', sans-serif;
  }
  h1 {
    position: absolute; left: 80px; right: 80px; top: 0; height: ${top}px;
    display: flex; align-items: center; justify-content: center; text-align: center;
    padding-bottom: 8px; color: #fff; text-wrap: balance;
    font: 700 80px/1.06 'Satoshi'; letter-spacing: -0.025em;
  }
  .bezel {
    position: absolute; left: ${left}px; top: ${top}px; padding: ${BEZEL}px;
    /* One centre for the bezel's, the screen's and the tab bar's corners. */
    border-radius: ${radius + BEZEL}px;
    background: linear-gradient(160deg, oklch(1 0 0 / 22%), oklch(1 0 0 / 8%));
    box-shadow:
      inset 0 0 0 1.5px oklch(1 0 0 / 18%),
      0 60px 120px -30px oklch(0 0 0 / 70%);
  }
  .screen {
    display: block; width: ${SCREEN_WIDTH}px; height: ${screenHeight}px;
    border-radius: ${radius}px; box-shadow: 0 0 0 1px oklch(0 0 0 / 60%);
  }
  .lifted {
    position: absolute; display: block;
    border-radius: ${LIFT_RADIUS * scale * LIFT_SCALE}px;
    box-shadow:
      0 40px 80px -16px oklch(0 0 0 / 55%),
      0 10px 24px -6px oklch(0 0 0 / 30%);
  }
  </style></head><body>
  <h1>${headline}</h1>
  <div class="bezel"><img class="screen" src="${dataUrl(screen.image)}"></div>
  ${lifted ? liftedHtml(lifted, scale, left + BEZEL, top + BEZEL) : ''}
  </body></html>`;
}

function liftedHtml(band, scale, screenLeft, screenTop) {
  const width = band.width * scale * LIFT_SCALE;
  const height = band.height * scale * LIFT_SCALE;
  const centerX = screenLeft + (band.x + band.width / 2) * scale;
  const centerY = screenTop + (band.y + band.height / 2) * scale;
  return `<img class="lifted" src="${dataUrl(band.image)}" style="left: ${centerX - width / 2}px; top: ${centerY - height / 2}px; width: ${width}px; height: ${height}px">`;
}

const dataUrl = (png) => `data:image/png;base64,${png.toString('base64')}`;
