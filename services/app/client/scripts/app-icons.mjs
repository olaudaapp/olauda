/*
 * Writes the app's icons and splash screens from the logo in
 * `src/shell/components/AppLogo.vue`:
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
 *   ios/.../Splash.imageset, android/.../drawable-<qualifiers>/splash.png
 *                                       the splash screens, light and dark
 *   public/apple-touch-icon.png, public/icon-*.png
 *                                       the web app's icons. The auth client and
 *                                       the homepage hold copies of the first.
 *                                       Browsers keep them for a year: when they
 *                                       change, raise the `?v=` where they are
 *                                       linked
 *
 * The mark is dark on white. Only iOS turns the icon around, when the person
 * has chosen dark, clear or tinted icons: the system draws its own background
 * then. Splash screens turn around in dark mode.
 *
 * The logo fills LOGO_SHARE of what the system shows of the icon: the whole
 * canvas on iOS, the 72 of an adaptive icon's 108 dp that a launcher's mask
 * leaves visible, which keeps the logo inside the 66 dp circle no mask cuts.
 * The web app's icons look the same next to them.
 *
 *   pnpm icons
 *
 * Needs Playwright with Chromium where Node finds it, like the store
 * screenshots; it is no dependency of the app. Set PLAYWRIGHT_CHANNEL=chrome
 * (or msedge) to use the installed browser.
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
/**
 * What a maskable web icon spans of that canvas: Chrome fits its safe zone,
 * 80% of the icon, to the 66 dp no mask cuts.
 */
const MASKABLE_SPAN_DP = 66 / 0.8;

const WEB_ICONS = {
  'apple-touch-icon': { size: 180, share: LOGO_SHARE },
  'icon-192': { size: 192, share: LOGO_SHARE },
  'icon-512': { size: 512, share: LOGO_SHARE },
  'icon-maskable-512': {
    size: 512,
    share: (LOGO_SHARE * ADAPTIVE_VISIBLE_DP) / MASKABLE_SPAN_DP,
  },
};

/** The logo on a splash screen, as a share of the longer side. */
const SPLASH_LOGO_SHARE = 0.16;
const IOS_SPLASH_SIZE = 2732;
/** Android's splash screens per density, the shorter and the longer side in px. */
const ANDROID_SPLASH_SIZES = {
  ldpi: [240, 320],
  mdpi: [320, 480],
  hdpi: [480, 800],
  xhdpi: [720, 1280],
  xxhdpi: [960, 1600],
  xxxhdpi: [1280, 1920],
};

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
    // A URL, since import() takes no Windows path.
    new URL(
      `../node_modules/@lucide/vue/dist/esm/icons/${name}.mjs`,
      import.meta.url,
    )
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

/** The logo centered on a background, `share` of the longer side wide. */
function logoImage(
  paths,
  { width, height, share, corner = 0, background = BACKGROUND, mark = MARK },
) {
  const logo = Math.max(width, height) * share;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" rx="${corner}" fill="${background}"/>
  <g transform="translate(${(width - logo) / 2} ${(height - logo) / 2}) scale(${logo / LOGO_VIEWBOX})" fill="${mark}">
${paths.map((d) => `    <path d="${d}"/>`).join('\n')}
  </g>
</svg>`;
}

async function renderPng(page, paths, options) {
  const { width, height } = options;
  await page.setViewportSize({ width, height });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${logoImage(paths, options)}</body></html>`,
  );
  return page.locator('svg').screenshot({ omitBackground: true });
}

async function writeLegacyIcons(page, paths) {
  for (const [density, size] of Object.entries(LEGACY_SIZES)) {
    const dir = `${androidRes}/mipmap-${density}`;
    await mkdir(dir, { recursive: true });
    for (const round of [false, true]) {
      const png = await renderPng(page, paths, {
        width: size,
        height: size,
        share: LOGO_SHARE,
        corner: round ? size / 2 : size * LEGACY_CORNER_SHARE,
      });
      const name = round ? 'ic_launcher_round' : 'ic_launcher';
      await writeFile(`${dir}/${name}.png`, png);
    }
  }
}

async function writeWebIcons(page, paths) {
  for (const [name, { size, share }] of Object.entries(WEB_ICONS)) {
    const png = await renderPng(page, paths, {
      width: size,
      height: size,
      share,
    });
    await writeFile(root(`public/${name}.png`), png);
  }
}

async function writeSplashScreens(page, paths) {
  for (const dark of [false, true]) {
    const splash = (width, height) =>
      renderPng(page, paths, {
        width,
        height,
        share: SPLASH_LOGO_SHARE,
        ...(dark && { background: MARK, mark: BACKGROUND }),
      });

    const ios = await splash(IOS_SPLASH_SIZE, IOS_SPLASH_SIZE);
    for (const scale of ['1x', '2x', '3x']) {
      const name = `Default@${scale}~universal~anyany${dark ? '-dark' : ''}.png`;
      await writeFile(
        root(`ios/App/App/Assets.xcassets/Splash.imageset/${name}`),
        ios,
      );
    }

    const night = dark ? '-night' : '';
    const writeAndroid = async (qualifiers, width, height) => {
      const dir = `${androidRes}/drawable${qualifiers}`;
      await mkdir(dir, { recursive: true });
      await writeFile(`${dir}/splash.png`, await splash(width, height));
    };
    await writeAndroid(night, ...ANDROID_SPLASH_SIZES.mdpi);
    for (const [density, [short, long]] of Object.entries(
      ANDROID_SPLASH_SIZES,
    )) {
      await writeAndroid(`-port${night}-${density}`, short, long);
      await writeAndroid(`-land${night}-${density}`, long, short);
    }
  }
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

  const browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL,
  });
  try {
    const page = await browser.newPage({ deviceScaleFactor: 1 });
    await writeLegacyIcons(page, paths);
    await writeWebIcons(page, paths);
    await writeSplashScreens(page, paths);
  } finally {
    await browser.close();
  }
}

await main();
