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

// These pages talk to the authorization server on their own origin. In
// development, Vite serves them and proxies the server's paths there; the
// Host header stays these pages', as the server expects behind Caddy.
const AUTH_SERVER_PATHS = [
  '/auth',
  '/authorize',
  '/token',
  '/revoke',
  '/userinfo',
  '/logout',
  '/oauth',
  '/.well-known',
];

function authServerProxy(): Record<string, ProxyOptions> {
  const target = process.env.AUTH_PROXY_TARGET ?? 'http://localhost:3002';
  return Object.fromEntries(
    AUTH_SERVER_PATHS.map((prefix) => [
      prefix,
      { target, xfwd: true } satisfies ProxyOptions,
    ]),
  );
}

export default defineConfig(({ command }) => ({
  plugins: [
    themeInitScript(),
    precompressedAssets(),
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
    __VUE_I18N_FULL_INSTALL__: false,
    __VUE_I18N_LEGACY_API__: false,
    __INTLIFY_DROP_MESSAGE_COMPILER__: command === 'build',
    __INTLIFY_PROD_DEVTOOLS__: false,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    // The CSP's font-src 'self' refuses data: URLs, so even the small font
    // subsets stay files.
    assetsInlineLimit: (filePath: string) =>
      filePath.endsWith('.woff2') ? false : undefined,
    rollupOptions: {
      output: {
        // Keeps Vue separate so Rollup does not hoist it into icon chunks, and
        // groups tiny icon/floating-ui files into precompressible chunks.
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/');
          if (
            normalized.includes('/node_modules/@vue/') ||
            normalized.includes('/node_modules/vue/') ||
            normalized.includes('/node_modules/vue-router/')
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
    port: 5174,
    proxy: authServerProxy(),
  },
}));
