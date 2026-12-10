/*
 * The store graphic: a caption, then the app's screenshot in a phone with
 * Android's status bar. Captions follow docs/style-guide.md like any text in
 * the app, and each fits on two lines.
 */
import { readFileSync } from 'node:fs';

const FONTS = new URL('../../src/assets/fonts/', import.meta.url);
const NBSP = ' ';

// Google Play takes 9:16 phone screenshots; 1080 px wide is the size it recommends.
export const WIDTH = 1080;
export const HEIGHT = 1920;

export const CAPTIONS = {
  home: {
    de: ['Start', 'Dein Schultag auf einen Blick.'],
    en: ['Home', 'Your school day at a glance.'],
    es: ['Inicio', 'Tu día de clases de un vistazo.'],
    fr: ['Accueil', 'Ta journée de cours en un coup d’œil.'],
    tr: ['Ana sayfa', 'Okul günün tek bakışta.'],
  },
  tasks: {
    de: ['Aufgaben', 'Für alle eingetragen. Für dich abgehakt.'],
    en: ['Tasks', 'Shared by the class. Checked off by you.'],
    es: ['Tareas', 'Anotadas para todos. Completadas por ti.'],
    fr: ['Tâches', 'Notées pour la classe. Cochées par toi.'],
    tr: ['Görevler', 'Herkes için eklenir. Sen işaretlersin.'],
  },
  schedule: {
    de: ['Stundenplan', 'Jede Planänderung direkt im Plan.'],
    en: ['Schedule', 'Every change, right in your schedule.'],
    es: ['Horario', 'Cada cambio, directo en tu horario.'],
    fr: ['Emploi du temps', 'Chaque changement, aussitôt dans l’horaire.'],
    tr: ['Ders programı', 'Her değişiklik anında programında.'],
  },
  solution: {
    de: ['Lösungen', 'Festgefahren? Die Lösung Schritt für Schritt.'],
    en: ['Solutions', 'Stuck? See it solved step by step.'],
    es: ['Soluciones', '¿Te trabaste? Resuelto paso a paso.'],
    fr: ['Solutions', `Ça coince${NBSP}? La solution pas à pas.`],
    tr: ['Çözümler', 'Takıldın mı? Adım adım çözüm.'],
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

/** The graphic around a screenshot: its caption above, the screenshot in a phone below. */
export function frameHtml([eyebrow, headline], screenshot) {
  const img = screenshot.toString('base64');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  ${FONT_FACES}
  * { box-sizing: border-box; margin: 0; }
  body {
    width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; position: relative;
    background:
      radial-gradient(900px 620px at 50% 108%, oklch(0.57 0.235 262.881 / 22%), transparent 70%),
      linear-gradient(180deg, oklch(0.974 0 0), oklch(0.94 0.008 262));
    font-family: 'Inter', sans-serif; color: #000;
  }
  .copy { padding: 104px 80px 0; text-align: center; }
  .eyebrow {
    display: inline-block; font: 600 30px/1 'Inter'; letter-spacing: 0.02em;
    color: oklch(0.57 0.235 262.881); background: oklch(0.57 0.235 262.881 / 10%);
    padding: 14px 26px; border-radius: 999px;
  }
  h1 {
    margin-top: 30px; font: 700 76px/1.06 'Satoshi'; letter-spacing: -0.025em;
    text-wrap: balance;
    /* Two lines, so the phone sits at the same place in every graphic. */
    min-height: 162px; display: flex; align-items: center; justify-content: center;
  }
  .phone {
    margin: 60px auto 0; width: 724px;
    padding: 15px; border-radius: 78px; background: #0b0b0c;
    box-shadow:
      0 0 0 3px #2a2a2d inset,
      0 50px 90px -20px oklch(0.25 0.08 262 / 45%),
      0 18px 40px -10px oklch(0 0 0 / 25%);
  }
  .screen { border-radius: 64px; overflow: hidden; background: #fff; }
  .status {
    height: 58px; padding: 0 40px; display: flex; align-items: center; justify-content: space-between;
    font: 600 25px/1 'Inter'; position: relative; background: #fff;
  }
  .camera {
    position: absolute; left: 50%; top: 15px; width: 28px; height: 28px; margin-left: -14px;
    border-radius: 50%; background: #0b0b0c;
  }
  .icons { display: flex; gap: 10px; align-items: center; }
  .shot { display: block; width: 100%; }
  </style></head><body>
  <div class="copy"><span class="eyebrow">${eyebrow}</span><h1>${headline}</h1></div>
  <div class="phone"><div class="screen">
    <div class="status"><span>10:12</span><span class="camera"></span>
      <span class="icons">
        <svg width="26" height="26" viewBox="0 0 24 24"><path d="M2 22h20V2z" fill="#000"/></svg>
        <svg width="28" height="26" viewBox="0 0 24 24"><path d="M12 21 0.5 8.5a16.5 16.5 0 0 1 23 0z" fill="#000"/></svg>
        <svg width="18" height="30" viewBox="0 0 12 22"><rect x="3.5" y="0" width="5" height="2" rx="1" fill="#000"/><rect x="0" y="2" width="12" height="20" rx="2.5" fill="#000"/></svg>
      </span></div>
    <img class="shot" src="data:image/png;base64,${img}">
  </div></div>
  </body></html>`;
}
