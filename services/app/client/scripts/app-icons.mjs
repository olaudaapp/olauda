/*
 * Writes the native apps' icons from the logo in `src/shell/components/AppLogo.vue`:
 *
 *   ios/App/App/AppIcon.icon            Icon Composer document; Xcode renders
 *                                       every size and appearance from it, and
 *                                       flat icons for iOS before Liquid Glass
 *   android/.../drawable/ic_launcher_foreground.xml
 *                                       the adaptive icon's foreground, also its
 *                                       monochrome (themed) layer
 *   android/.../mipmap-<density>/ic_launcher{,_round}.png
 *                                       Android 7, which knows no adaptive icons
 *   android/.../drawable(-anydpi-v26)/ic_shortcut_<action>.xml
 *                                       the quick actions' icons (res/xml/shortcuts.xml),
 *                                       drawn as the app draws them
 *
 * The mark is dark on white. Only iOS turns it around, when the person has
 * chosen dark, clear or tinted icons: the system draws its own background
 * then.
 *
 * The logo fills LOGO_SHARE of what the system shows of the icon: the whole
 * canvas on iOS, the 72 of an adaptive icon's 108 dp that a launcher's mask
 * leaves visible, which keeps the logo inside the 66 dp circle no mask cuts.
 *
 *   pnpm icons
 *
 * Needs Playwright with Chromium where Node finds it, like the store
 * screenshots; it is no dependency of the app.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');

const LOGO_SHARE = 0.7;
/** Android's background; iOS takes the system's own light and dark ones. */
const BACKGROUND = '#FFFFFF';
const MARK = '#0F0F0F';
/** The mark on the system's dark background, as Apple's own icons draw it. */
const DARK_MARK = 'extended-gray:1.00000,1.00000';
const LOGO_VIEWBOX = 1024;

/** Adaptive icons: the canvas and the part of it a mask leaves visible. */
const ADAPTIVE_CANVAS_DP = 108;
const ADAPTIVE_VISIBLE_DP = 72;

/** Legacy launcher icons per density, in px (48 dp each). */
const LEGACY_SIZES = {
  ldpi: 36,
  mdpi: 48,
  hdpi: 72,
  xhdpi: 96,
  xxhdpi: 144,
  xxxhdpi: 192,
};
/** The corners of Android 7's square launcher icons. */
const LEGACY_CORNER_SHARE = 0.08;

/**
 * The quick actions' glyphs, by the name of their icon in res/xml/shortcuts.xml:
 * the app's own (src/assets/appIcons.json) or Lucide's.
 */
const SHORTCUT_GLYPHS = {
  new_task: { app: 'tasks' },
  new_note: { app: 'notes' },
  upload_files: { lucide: 'file-up' },
};
const LUCIDE_SIZE = 24;
const APP_ICON_SIZE = 20;
/** The glyph on an adaptive shortcut icon's 108 dp canvas. */
const SHORTCUT_GLYPH_DP = 40;
/** Android 7's shortcut icons: a circle with the glyph, like its own. */
const LEGACY_SHORTCUT_DP = 48;
const LEGACY_SHORTCUT_CIRCLE_DP = 44;
const LEGACY_SHORTCUT_GLYPH_DP = 24;

const root = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const androidRes = root('android/app/src/main/res');

async function logoPaths() {
  const vue = await readFile(root('src/shell/components/AppLogo.vue'), 'utf8');
  const paths = [...vue.matchAll(/\sd="([^"]+)"/g)].map((match) => match[1]);
  if (paths.length === 0) throw new Error('AppLogo.vue has no paths');
  return paths;
}

/** The logo filling a 1024 canvas; Icon Composer scales the layer. */
function iconComposerLogo(paths) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${LOGO_VIEWBOX}" height="${LOGO_VIEWBOX}" viewBox="0 0 ${LOGO_VIEWBOX} ${LOGO_VIEWBOX}">
${paths.map((d) => `  <path fill="${MARK}" d="${d}"/>`).join('\n')}
</svg>
`;
}

function iconComposerDocument() {
  const [r, g, b] = [1, 3, 5].map(
    (start) => parseInt(MARK.slice(start, start + 2), 16) / 255,
  );
  const channel = (value) => value.toFixed(5);
  return {
    // Apple's own light and dark backgrounds, so dark icons look like the
    // system's rather than a color of ours. Clear and tinted icons are drawn
    // from the tinted appearance, which keeps what is light and lets through
    // what is dark: there the mark is light on dark, as in the dark icon.
    'fill-specializations': [
      { value: 'system-light' },
      { appearance: 'dark', value: 'system-dark' },
      { appearance: 'tinted', value: 'system-dark' },
    ],
    groups: [
      {
        layers: [
          {
            'fill-specializations': [
              {
                value: {
                  solid: `srgb:${channel(r)},${channel(g)},${channel(b)},1.00000`,
                },
              },
              { appearance: 'dark', value: { solid: DARK_MARK } },
              { appearance: 'tinted', value: { solid: DARK_MARK } },
            ],
            'image-name': 'logo.svg',
            name: 'logo',
            position: { scale: LOGO_SHARE, 'translation-in-points': [0, 0] },
          },
        ],
        shadow: { kind: 'neutral', opacity: 0.5 },
        // The mark stays solid, as everywhere else it appears.
        translucency: { enabled: false, value: 0.5 },
      },
    ],
    'supported-platforms': { squares: 'shared' },
  };
}

function adaptiveForeground(paths) {
  const size = ADAPTIVE_VISIBLE_DP * LOGO_SHARE;
  const scale = size / LOGO_VIEWBOX;
  const offset = (ADAPTIVE_CANVAS_DP - size) / 2;
  const number = (value) => Number(value.toFixed(5));
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Written by scripts/app-icons.mjs from src/shell/components/AppLogo.vue. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="${ADAPTIVE_CANVAS_DP}dp"
    android:height="${ADAPTIVE_CANVAS_DP}dp"
    android:viewportWidth="${ADAPTIVE_CANVAS_DP}"
    android:viewportHeight="${ADAPTIVE_CANVAS_DP}">
    <group
        android:scaleX="${number(scale)}"
        android:scaleY="${number(scale)}"
        android:translateX="${number(offset)}"
        android:translateY="${number(offset)}">
${paths
  .map(
    (d) => `        <path
            android:fillColor="${MARK}"
            android:pathData="${d}" />`,
  )
  .join('\n')}
    </group>
</vector>
`;
}

async function lucideNodes(name) {
  const icon = await import(
    root(`node_modules/@lucide/vue/dist/esm/icons/${name}.mjs`)
  );
  return icon.__iconData.node;
}

/** A Lucide element as path data, which is all a vector drawable draws. */
function lucidePathData([tag, attrs]) {
  if (tag === 'path') return attrs.d;
  if (tag === 'rect') {
    const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((key) =>
      Number(attrs[key]),
    );
    const r = Number(attrs.rx ?? 0);
    return `M${x + r},${y}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0 1 -${r},${r}h-${w - 2 * r}a${r},${r} 0 0 1 -${r},-${r}v-${h - 2 * r}a${r},${r} 0 0 1 ${r},-${r}z`;
  }
  if (tag === 'circle') {
    const [cx, cy, r] = ['cx', 'cy', 'r'].map((key) => Number(attrs[key]));
    return `M${cx - r},${cy}a${r},${r} 0 1 0 ${2 * r},0a${r},${r} 0 1 0 -${2 * r},0z`;
  }
  throw new Error(`Lucide <${tag}> has no path form here`);
}

/** A glyph's paths in the mark's color, and the size of the square they are drawn on. */
async function shortcutGlyph({ app, lucide }) {
  if (app) {
    const paths = JSON.parse(
      await readFile(root('src/assets/appIcons.json'), 'utf8'),
    );
    return {
      size: APP_ICON_SIZE,
      paths: [
        `        <path
            android:pathData="${paths[app]}"
            android:fillColor="${MARK}"
            android:fillType="evenOdd" />`,
      ],
    };
  }
  const nodes = await lucideNodes(lucide);
  return {
    size: LUCIDE_SIZE,
    paths: nodes.map(
      (node) => `        <path
            android:pathData="${lucidePathData(node)}"
            android:strokeColor="${MARK}"
            android:strokeWidth="2"
            android:strokeLineCap="round"
            android:strokeLineJoin="round" />`,
    ),
  };
}

/** The glyph, `width` dp wide and centered on `canvas` dp. */
function glyphGroup({ size, paths }, canvas, width) {
  const scale = Number((width / size).toFixed(5));
  const offset = (canvas - width) / 2;
  return `    <group
        android:scaleX="${scale}"
        android:scaleY="${scale}"
        android:translateX="${offset}"
        android:translateY="${offset}">
${paths.join('\n')}
    </group>`;
}

function vector(canvas, body) {
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Written by scripts/app-icons.mjs. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="${canvas}dp"
    android:height="${canvas}dp"
    android:viewportWidth="${canvas}"
    android:viewportHeight="${canvas}">
${body}
</vector>
`;
}

async function writeShortcutIcons() {
  for (const [name, source] of Object.entries(SHORTCUT_GLYPHS)) {
    const glyph = await shortcutGlyph(source);
    await writeFile(
      `${androidRes}/drawable/ic_shortcut_${name}_glyph.xml`,
      vector(
        ADAPTIVE_CANVAS_DP,
        glyphGroup(glyph, ADAPTIVE_CANVAS_DP, SHORTCUT_GLYPH_DP),
      ),
    );
    const r = LEGACY_SHORTCUT_CIRCLE_DP / 2;
    const c = LEGACY_SHORTCUT_DP / 2;
    await writeFile(
      `${androidRes}/drawable/ic_shortcut_${name}.xml`,
      vector(
        LEGACY_SHORTCUT_DP,
        `    <path
        android:fillColor="${BACKGROUND}"
        android:pathData="M${c - r},${c}a${r},${r} 0 1 0 ${2 * r},0a${r},${r} 0 1 0 -${2 * r},0z" />
${glyphGroup(glyph, LEGACY_SHORTCUT_DP, LEGACY_SHORTCUT_GLYPH_DP)}`,
      ),
    );
    await mkdir(`${androidRes}/drawable-anydpi-v26`, { recursive: true });
    await writeFile(
      `${androidRes}/drawable-anydpi-v26/ic_shortcut_${name}.xml`,
      `<?xml version="1.0" encoding="utf-8"?>
<!-- Written by scripts/app-icons.mjs. -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@drawable/ic_shortcut_${name}_glyph"/>
</adaptive-icon>
`,
    );
  }
}

/** A legacy launcher icon: the logo on the background, square or round. */
function legacyIcon(paths, size, round) {
  const logo = size * LOGO_SHARE;
  const offset = (size - logo) / 2;
  const corner = round ? size / 2 : size * LEGACY_CORNER_SHARE;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${corner}" fill="${BACKGROUND}"/>
  <g transform="translate(${offset} ${offset}) scale(${logo / LOGO_VIEWBOX})" fill="${MARK}">
${paths.map((d) => `    <path d="${d}"/>`).join('\n')}
  </g>
</svg>`;
}

async function renderPng(page, svg, size) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${svg}</body></html>`,
  );
  return page.locator('svg').screenshot({ omitBackground: true });
}

async function main() {
  const paths = await logoPaths();

  const iconDir = root('ios/App/App/AppIcon.icon');
  await mkdir(`${iconDir}/Assets`, { recursive: true });
  await writeFile(`${iconDir}/Assets/logo.svg`, iconComposerLogo(paths));
  await writeFile(
    `${iconDir}/icon.json`,
    `${JSON.stringify(iconComposerDocument(), null, 2)}\n`,
  );

  await writeFile(
    `${androidRes}/drawable/ic_launcher_foreground.xml`,
    adaptiveForeground(paths),
  );

  await writeShortcutIcons();

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ deviceScaleFactor: 1 });
    for (const [density, size] of Object.entries(LEGACY_SIZES)) {
      const dir = `${androidRes}/mipmap-${density}`;
      await mkdir(dir, { recursive: true });
      for (const round of [false, true]) {
        const png = await renderPng(page, legacyIcon(paths, size, round), size);
        const name = round ? 'ic_launcher_round' : 'ic_launcher';
        await writeFile(`${dir}/${name}.png`, png);
      }
    }
  } finally {
    await browser.close();
  }
}

await main();
