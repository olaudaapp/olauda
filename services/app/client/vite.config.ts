import { readFileSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants as zlibConstants, gzip } from 'node:zlib';
import { defineConfig, type Plugin, type ProxyOptions } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import Components from 'unplugin-vue-components/vite';

/**
 * Normalizes `theme-init.js` to a single LF-independent snippet so its inline
 * script text (and CSP sha256 hash) is identical across Windows and Linux.
 */
function inlineThemeInitSource(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// The theme must be known before first paint; inlining avoids a render-blocking
// network round-trip while CSP allows only its exact sha256 hash.
function themeInitScript(): Plugin {
  const fileName = 'theme-init.js';
  let publicDir = '';

  return {
    name: 'theme-init-script',
    configResolved(config) {
      publicDir = config.publicDir;
    },
    transformIndexHtml() {
      const source = inlineThemeInitSource(
        readFileSync(path.join(publicDir, fileName), 'utf8'),
      );
      return [
        {
          tag: 'script',
          children: source,
          injectTo: 'head-prepend',
        },
      ];
    },
  };
}

// Starts DNS + TCP + TLS to the cross-origin API in parallel with the entry
// bundle so the first auth/profile requests do not pay connection setup later.
function apiPreconnect(): Plugin {
  return {
    name: 'api-preconnect',
    transformIndexHtml() {
      const apiUrl = process.env.VITE_API_URL;
      if (!apiUrl || !/^https?:\/\//i.test(apiUrl)) return [];
      const origin = new URL(apiUrl).origin;
      return [
        {
          tag: 'link',
          attrs: { rel: 'preconnect', href: origin, crossorigin: '' },
          injectTo: 'head-prepend',
        },
      ];
    },
  };
}

// Fetches the two fonts most text is set in alongside the bundle, so text is not
// drawn in a fallback first and then wrapped anew. `pre` lets the build rewrite
// the paths to the files it emits.
function fontPreload(): Plugin {
  return {
    name: 'font-preload',
    transformIndexHtml: {
      order: 'pre',
      handler: () =>
        ['Inter-Latin', 'Satoshi-Latin'].map((font) => ({
          tag: 'link',
          attrs: {
            rel: 'preload',
            href: `/src/assets/fonts/${font}.woff2`,
            as: 'font',
            type: 'font/woff2',
            crossorigin: '',
          },
          injectTo: 'head',
        })),
    },
  };
}

const BUILT_IN_SUBJECTS_ID = 'virtual:built-in-subjects';
const RESOLVED_BUILT_IN_SUBJECTS_ID = `\0${BUILT_IN_SUBJECTS_ID}`;
const SUPPORTED_LOCALES = ['de', 'en', 'es', 'fr', 'tr'] as const;

// Builds the cross-locale subject lookup table at build time so group pages do
// not import all five full courses.json locale files just for subject names.
function builtInSubjects(): Plugin {
  let root = '';

  return {
    name: 'built-in-subjects',
    configResolved(config) {
      root = config.root;
    },
    resolveId(id) {
      if (id === BUILT_IN_SUBJECTS_ID) return RESOLVED_BUILT_IN_SUBJECTS_ID;
    },
    load(id) {
      if (id !== RESOLVED_BUILT_IN_SUBJECTS_ID) return;
      const byLabel = new Map<string, string>();
      const normalize = (value: string) =>
        value.trim().replace(/İ/g, 'i').toLowerCase();

      for (const locale of SUPPORTED_LOCALES) {
        const file = path.join(root, 'src/i18n/locales', locale, 'courses.json');
        this.addWatchFile(file);
        const { subjects } = JSON.parse(readFileSync(file, 'utf8')) as {
          subjects: Record<string, string>;
        };
        for (const [key, label] of Object.entries(subjects)) {
          byLabel.set(normalize(key), key);
          byLabel.set(normalize(label), key);
        }
      }

      return `export default ${JSON.stringify([...byLabel.entries()])};`;
    },
  };
}

// Fonts and images are compressed formats already.
const COMPRESSIBLE_FILE = /\.(?:html|js|css|json|webmanifest|svg|txt|xml)$/;
// Below this, framing overhead outweighs any compression savings; writeIfSmaller
// also skips files that do not shrink.
const MIN_COMPRESSIBLE_BYTES = 256;

const brotliCompressAsync = promisify(brotliCompress);
const gzipAsync = promisify(gzip);

// nginx serves these .br and .gz files as they are (brotli_static,
// gzip_static), so every file is compressed once at maximum quality, which
// would be far too slow per request.
function precompressedAssets(): Plugin {
  let outDir = '';

  return {
    name: 'precompressed-assets',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      const entries = await readdir(outDir, {
        recursive: true,
        withFileTypes: true,
      });
      await Promise.all(
        entries
          .filter(
            (entry) => entry.isFile() && COMPRESSIBLE_FILE.test(entry.name),
          )
          .map((entry) => precompress(path.join(entry.parentPath, entry.name))),
      );
    },
  };
}

async function precompress(file: string): Promise<void> {
  const source = await readFile(file);
  if (source.length < MIN_COMPRESSIBLE_BYTES) return;

  const [brotli, gzipped] = await Promise.all([
    brotliCompressAsync(source, {
      params: {
        [zlibConstants.BROTLI_PARAM_MODE]: zlibConstants.BROTLI_MODE_TEXT,
        [zlibConstants.BROTLI_PARAM_QUALITY]: zlibConstants.BROTLI_MAX_QUALITY,
        [zlibConstants.BROTLI_PARAM_SIZE_HINT]: source.length,
      },
    }),
    gzipAsync(source, { level: zlibConstants.Z_BEST_COMPRESSION }),
  ]);
  await Promise.all([
    writeIfSmaller(`${file}.br`, brotli, source),
    writeIfSmaller(`${file}.gz`, gzipped, source),
  ]);
}

async function writeIfSmaller(
  file: string,
  compressed: Buffer,
  source: Buffer,
): Promise<void> {
  if (compressed.length < source.length) await writeFile(file, compressed);
}

const { version } = JSON.parse(
  readFileSync(path.join(__dirname, 'package.json'), 'utf8'),
) as { version: string };

function apiProxy(): Record<string, ProxyOptions> {
  // With VITE_API_URL=/api the browser only talks to this origin, so the app
  // also works from other devices on the network. The server rate-limits by
  // X-Forwarded-For, which nginx sets in production and xfwd sets here.
  return {
    '/api': {
      target: process.env.API_PROXY_TARGET ?? 'http://localhost:3000',
      changeOrigin: true,
      xfwd: true,
      rewrite: (path) => path.replace(/^\/api/, ''),
    },
  };
}

function nativeBuild(mode: string) {
  return mode === 'ios' || mode === 'android';
}

export default defineConfig(({ command, mode }) => ({
  plugins: [
    apiPreconnect(),
    themeInitScript(),
    // The iOS app is set in the system font and would never use them.
    ...(mode !== 'ios' ? [fontPreload()] : []),
    builtInSubjects(),
    // nginx serves the .br and .gz copies; the native apps load the files
    // from the device, and Android refuses x.js beside x.js.gz.
    ...(!nativeBuild(mode) ? [precompressedAssets()] : []),
    vue(),
    tailwindcss(),
    Components({
      dirs: ['src/common/components'],
      extensions: ['vue'],
      dts: true,
    }),
  ],
  // Tree-shakes unused vue-i18n features (legacy API, global component
  // registration, and the runtime message compiler replaced by compileMessage).
  // The compiler stays enabled outside `build` so unit tests can compare
  // against vue-i18n's built-in compiler.
  define: {
    ...(nativeBuild(mode) && {
      'import.meta.env.VITE_CLIENT': JSON.stringify('native'),
    }),
    __APP_VERSION__: JSON.stringify(version),
    __VUE_I18N_FULL_INSTALL__: false,
    __VUE_I18N_LEGACY_API__: false,
    __INTLIFY_DROP_MESSAGE_COMPILER__: command === 'build',
    __INTLIFY_PROD_DEVTOOLS__: false,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      'lucide-original': '@lucide/vue',
      // The app's own icons stand in for Lucide's, on iOS the system's do.
      '@lucide/vue': path.resolve(
        __dirname,
        `src/common/utils/${mode === 'ios' ? 'iosIcons' : 'appIcons'}.ts`,
      ),
    },
  },
  build: {
    // The CSP's font-src 'self' refuses data: URLs, so even the small font
    // subsets stay files.
    assetsInlineLimit: (filePath: string) =>
      filePath.endsWith('.woff2') ? false : undefined,
    rollupOptions: {
      output: {
        // Keeps the core runtime separate so Rollup does not hoist Vue into
        // the icons chunk, and groups tiny (<500 B) icon files and floating-ui
        // into single precompressible chunks.
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/');
          if (
            normalized.includes('/node_modules/@vue/') ||
            normalized.includes('/node_modules/vue/') ||
            normalized.includes('/node_modules/vue-router/') ||
            normalized.includes('/node_modules/pinia/')
          ) {
            return 'vue-vendor';
          }
          if (normalized.includes('/node_modules/@lucide/vue/')) return 'icons';
          if (normalized.includes('/node_modules/@floating-ui/')) {
            return 'floating-ui';
          }
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: apiProxy(),
  },
}));
