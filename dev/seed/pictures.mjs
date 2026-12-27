/*
 * The files pupils upload, drawn instead of photographed: crooked photos of
 * boards, notebooks and worksheets, and profile pictures. As SVG, which every
 * browser shows and which needs no picture in the repository.
 */
import { chance } from './random.mjs';

const escapeXml = (text) =>
  text.replace(
    /[&<>]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c],
  );

const HANDWRITING =
  "'Segoe Print','Bradley Hand','Ink Free','Comic Sans MS',cursive";

const svg = (width, height, content) => ({
  width,
  height,
  bytes: Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${content}</svg>`,
  ),
});

/** Uneven light and a slight tilt, as in a photo taken in passing. */
function photographed(name, width, height, background, content) {
  const tilt = (chance(name, 'tilt') - 0.5) * 5;
  return svg(
    width,
    height,
    `<defs><radialGradient id="light" cx="${30 + chance(name, 'x') * 40}%" cy="${20 + chance(name, 'y') * 40}%" r="90%"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".6" stop-color="#000" stop-opacity=".04"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></radialGradient></defs>
    <rect width="${width}" height="${height}" fill="${background}"/>
    <g transform="rotate(${tilt} ${width / 2} ${height / 2})">${content}</g>
    <rect width="${width}" height="${height}" fill="url(#light)"/>`,
  );
}

function handwriting(name, lines, { x, y, size, leading, color }) {
  return lines
    .map((line, i) => {
      const slip = (chance(name, i) - 0.5) * 3;
      return `<text x="${x + slip * 4}" y="${y + i * leading}" transform="rotate(${slip * 0.35} ${x} ${y + i * leading})" font-family="${HANDWRITING}" font-size="${size}" fill="${color}">${escapeXml(line)}</text>`;
    })
    .join('');
}

const board = (name, lines, { white = false } = {}) =>
  photographed(
    name,
    1600,
    1200,
    '#6d6557',
    `<rect x="40" y="90" width="1520" height="980" fill="#a58a63"/><rect x="66" y="116" width="1468" height="928" fill="${white ? '#e9ebe7' : '#27483b'}"/>
    <ellipse cx="1080" cy="520" rx="380" ry="170" fill="#fff" opacity=".05"/>
    ${handwriting(name, lines, { x: 130, y: 230, size: 58, leading: 104, color: white ? '#1f3a93' : '#f3f1e6' })}`,
  );

function notebook(name, lines, { grid = true } = {}) {
  const rules = Array.from({ length: grid ? 80 : 38 }, (_, i) =>
    grid
      ? `<path d="M0 ${i * 26}H1200M${i * 26} 0V1600"/>`
      : `<path d="M0 ${110 + i * 42}H1200"/>`,
  ).join('');
  return photographed(
    name,
    1200,
    1600,
    '#8c7355',
    `<rect x="36" y="30" width="1130" height="1540" fill="#fbfaf4"/><g stroke="#9db7d3" stroke-width="1.4" opacity=".7">${rules}</g><path d="M190 30V1570" stroke="#d98a8a" stroke-width="2"/>
    ${handwriting(name, lines, { x: 220, y: 170, size: 42, leading: 78, color: '#1f3a93' })}`,
  );
}

const worksheet = (name, title, lines) =>
  photographed(
    name,
    1200,
    1600,
    '#b9b2a6',
    `<rect x="50" y="44" width="1100" height="1512" fill="#f7f7f5"/>
    <text x="120" y="130" font-family="Arial, sans-serif" font-size="24" fill="#444">Name: ______________________     Datum: ____________</text>
    <text x="120" y="220" font-family="Arial, sans-serif" font-size="42" font-weight="700" fill="#222">${escapeXml(title)}</text>
    ${lines.map((line, i) => `<text x="120" y="${310 + i * 62}" font-family="Arial, sans-serif" font-size="29" fill="#2b2b2b">${escapeXml(line)}</text>`).join('')}`,
  );

export const PHOTOS = {
  'book-math': () =>
    worksheet('book-math', '84   Quadratische Funktionen', [
      '3  Bestimme den Scheitelpunkt und die Nullstellen.',
      '    a) f(x) = x² − 6x + 5',
      '    b) f(x) = x² + 2x − 8',
      '    c) f(x) = x² − 4x + 4',
      '    d) f(x) = 2x² − 8x',
      '    *e) f(x) = −x² + 3x + 1',
      '',
      '4  Zeichne die Graphen aus Aufgabe 3.',
      '',
      '5  Ein Ball wird geworfen. Seine Höhe in Metern',
      '    beschreibt h(t) = −5t² + 10t + 1,8.',
      '    Wann ist er am höchsten Punkt?',
    ]),
  'board-math': () =>
    board('board-math', [
      'Scheitelpunktform',
      'x² − 6x + 5',
      '= x² − 6x + 9 − 9 + 5',
      '= (x − 3)² − 4',
      '→ S (3 | −4)',
      '!! Vorzeichen !!',
      'HA: S. 84 Nr. 3a–d, 5',
    ]),
  'board-math-2': () =>
    board('board-math-2', [
      'x₁/₂ = −p/2 ± √( (p/2)² − q )',
      '',
      'D > 0  2 Lösungen',
      'D = 0  1 Lösung',
      'D < 0  keine',
    ]),
  'board-chem': () =>
    board(
      'board-chem',
      [
        'Kupfer + Schwefel → Kupfersulfid',
        '2 Cu + S → Cu₂S',
        'exotherm!',
        'm(Cu) = 1,6 g   m(S) = 0,4 g',
      ],
      { white: true },
    ),
  'board-chem-2': () =>
    board('board-chem-2', [
      'Beobachtung:',
      '– glüht auf',
      '– blauschwarzer Stoff',
      'Gr. 2:  3,21 g / 0,81 g / 4,01 g',
      'Gr. 4:  (umgekippt)',
    ]),
  'notebook-chem': () =>
    notebook('notebook-chem', [
      'Protokoll',
      'Geräte: Reagenzglas, Brenner,',
      'Klammer, Waage',
      'Durchführung: siehe Buch',
      'Beobachtung: es glüht und',
      'stinkt',
      'Auswertung: ???',
    ]),
  'notebook-bio': () =>
    notebook(
      'notebook-bio',
      [
        'Mitose',
        '1. Prophase – Chromosomen',
        '    werden sichtbar',
        '2. Metaphase – alle in der Mitte',
        '3. Anaphase – werden getrennt',
        '4. Telophase – 2 Kerne',
        '',
        'Klausur: Reihenfolge!!',
      ],
      { grid: false },
    ),
  'worksheet-physics': () =>
    worksheet('worksheet-physics', 'Reihen- und Parallelschaltung', [
      '1. Zwei Widerstände R₁ = 20 Ω und R₂ = 30 Ω sind in',
      '    Reihe an 10 V angeschlossen.',
      '    a) Berechne den Gesamtwiderstand.',
      '    b) Wie groß ist die Stromstärke?',
      '',
      '2. Dieselben Widerstände werden parallel geschaltet.',
      '    Berechne erneut a) und b).',
      '',
      '3. Begründe: Warum sind Steckdosen im Haus parallel',
      '    geschaltet?',
    ]),
  'worksheet-physics-2': () =>
    worksheet('worksheet-physics-2', 'Ohmsches Gesetz: Messreihe', [
      'U in V     2      4      6      8      10',
      'I in mA    41     79    122    158    203',
      '',
      '1. Zeichne das U-I-Diagramm.',
      '2. Bestimme R.',
    ]),
  'slide-history': () =>
    svg(
      1600,
      900,
      `<rect width="1600" height="900" fill="#1d2430"/><text x="110" y="190" font-family="Georgia, serif" font-size="76" fill="#fff">Krisenjahr 1923</text>${['Ruhrbesetzung', 'Hyperinflation', 'Hitlerputsch', 'Währungsreform'].map((line, i) => `<text x="110" y="${330 + i * 110}" font-family="Georgia, serif" font-size="52" fill="#c9d3e3">${i + 1}. ${line}</text>`).join('')}<circle cx="1290" cy="470" r="190" fill="none" stroke="#e0b252" stroke-width="16"/><text x="1290" y="495" text-anchor="middle" font-family="Georgia, serif" font-size="72" fill="#e0b252">10¹²</text>`,
    ),
};

const face = (background, content) =>
  svg(
    512,
    512,
    `<rect width="512" height="512" fill="${background}"/>${content}`,
  );

export const AVATARS = {
  cat: () =>
    face(
      '#d8c6ae',
      '<path d="M130 210L120 70l110 70h60l105-70-12 145c30 150-40 250-126 250S95 360 130 210z" fill="#5c5148"/><ellipse cx="205" cy="265" rx="26" ry="30" fill="#d8e06a"/><ellipse cx="312" cy="265" rx="26" ry="30" fill="#d8e06a"/><ellipse cx="205" cy="265" rx="7" ry="26"/><ellipse cx="312" cy="265" rx="7" ry="26"/><path d="M245 325h28l-14 16z" fill="#e59a9a"/><path d="M60 330l120 10M60 380l120-15M455 330l-120 10M455 380l-120-15" stroke="#efe6da" stroke-width="4"/>',
    ),
  dog: () =>
    face(
      '#7fa36b',
      '<ellipse cx="256" cy="280" rx="140" ry="160" fill="#c98f52"/><path d="M130 170c-70 20-70 170-30 210 30-20 50-120 60-180zM382 170c70 20 70 170 30 210-30-20-50-120-60-180z" fill="#7d4f27"/><circle cx="205" cy="250" r="17"/><circle cx="307" cy="250" r="17"/><ellipse cx="256" cy="345" rx="70" ry="56" fill="#f2e1c9"/><ellipse cx="256" cy="320" rx="28" ry="20"/><path d="M240 380h34v44c0 22-34 22-34 0z" fill="#e5737c"/>',
    ),
  sunset: () =>
    face(
      '#f2a65a',
      '<rect width="512" height="180" fill="#5a4a7f"/><rect y="150" width="512" height="90" fill="#c4627a"/><circle cx="300" cy="300" r="78" fill="#ffe08a"/><rect y="330" width="512" height="182" fill="#27405e"/><path d="M200 380h200M230 420h140M260 460h80" stroke="#ffd98a" stroke-width="9" opacity=".8"/>',
    ),
  game: () =>
    face(
      '#101418',
      '<path d="M60 420V300h70v-60h80v90h90V200h80v120h70v100z" fill="#3da35d"/><rect x="230" y="110" width="40" height="40" fill="#ffd23f"/><rect x="310" y="90" width="40" height="40" fill="#ffd23f"/><rect x="100" y="180" width="44" height="60" fill="#ee4266"/>',
    ),
  flowers: () =>
    face(
      '#e8efe3',
      [
        [150, 180],
        [330, 140],
        [250, 300],
        [390, 340],
        [120, 370],
      ]
        .map(
          ([x, y], i) =>
            `<g transform="translate(${x} ${y})" fill="${['#e76f8a', '#8a6fe7', '#f0b429'][i % 3]}">${[0, 72, 144, 216, 288].map((a) => `<ellipse cy="-38" rx="24" ry="36" transform="rotate(${a})"/>`).join('')}<circle r="20" fill="#fff3c4"/></g>`,
        )
        .join(''),
    ),
  football: () =>
    face(
      '#4c9a4a',
      '<path d="M0 90h512M0 270h512M0 450h512" stroke="#5bae58" stroke-width="80"/><circle cx="256" cy="262" r="140" fill="#fff"/><path d="M256 205l54 40-20 63h-68l-20-63z"/><path d="M256 122v83M310 245l78-30M290 308l50 68M222 308l-50 68M202 245l-78-30" stroke="#000" stroke-width="9"/>',
    ),
  plain: () =>
    face(
      '#33415c',
      '<circle cx="256" cy="200" r="88" fill="#7d8597"/><path d="M80 512c0-140 352-140 352 0z" fill="#7d8597"/>',
    ),
  classPicture: () =>
    svg(
      800,
      800,
      `<rect width="800" height="800" fill="#b7cbd6"/><rect y="520" width="800" height="280" fill="#8b9a6b"/><rect x="90" y="150" width="620" height="390" fill="#d9c7a8"/>${[0, 1, 2, 3].map((i) => `<rect x="${130 + i * 145}" y="210" width="100" height="120" fill="#5f7d95"/>`).join('')}${Array.from({ length: 13 }, (_, i) => `<g transform="translate(${70 + i * 55} ${560 + (i % 3) * 26})"><circle r="25" fill="${['#e8b795', '#8d5a3b', '#f0cdb0', '#c68a62'][i % 4]}"/><path d="M-34 105c0-90 68-90 68 0z" fill="${['#33415c', '#b23a48', '#e0a458', '#4f6d4a', '#ddd'][i % 5]}"/></g>`).join('')}`,
    ),
  yearPicture: () =>
    face(
      '#141414',
      '<text x="256" y="245" text-anchor="middle" font-family="Impact, sans-serif" font-size="120" fill="#fff">ABI</text><text x="256" y="365" text-anchor="middle" font-family="Impact, sans-serif" font-size="120" fill="#e5c04b">2028</text>',
    ),
};
