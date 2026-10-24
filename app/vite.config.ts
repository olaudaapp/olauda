import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants as zlibConstants, gzip } from 'node:zlib';
import { defineConfig, type Plugin, type ProxyOptions } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import Components from 'unplugin-vue-components/vite';

// The theme must be known before first paint, so this stays a classic blocking
// script; the CSP forbids inline scripts, and nginx serves .js as immutable,
// hence the content hash in the URL.
function themeInitScript(): Plugin {
  const fileName = 'theme-init.js';
  let base = '/';
  let publicDir = '';

  return {
    name: 'theme-init-script',
    configResolved(config) {
      base = config.base;
      publicDir = config.publicDir;
    },
    transformIndexHtml() {
      const source = readFileSync(path.join(publicDir, fileName));
      const hash = createHash('sha256')
        .update(source)
        .digest('hex')
        .slice(0, 8);
      return [
        {
          tag: 'script',
          attrs: { src: `${base}${fileName}?v=${hash}` },
          injectTo: 'head-prepend',
        },
      ];
    },
  };
}

// Fonts and images are compressed formats already.
const COMPRESSIBLE_FILE = /\.(?:html|js|css|json|webmanifest|svg|txt|xml)$/;
// Matches nginx's gzip_min_length: below this, compression saves too little
// to be worth a second file.
const MIN_COMPRESSIBLE_BYTES = 1000;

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

// `--mode login` builds the login UI for the authorization server's origin
// from login.html; the app is the default build.
const LOGIN_MODE = 'login';
const LOGIN_PAGE = 'login.html';

// The login UI talks to the authorization server on its own origin. In
// development, Vite serves it and proxies these paths there.
const AUTH_SERVER_PATHS = [
  '/auth',
  '/authorize',
  '/token',
  '/revoke',
  '/userinfo',
  '/logout',
  '/.well-known',
];

// Serves and emits login.html as the login UI's index.html, so its SPA
// fallback works like the app's, in development and behind nginx.
function loginPage(): Plugin {
  return {
    name: 'login-page',
    enforce: 'post',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const isPage =
          req.headers.accept?.includes('text/html') &&
          !AUTH_SERVER_PATHS.some((prefix) => req.url?.startsWith(prefix));
        if (isPage) req.url = `/${LOGIN_PAGE}`;
        next();
      });
    },
    generateBundle(_options, bundle) {
      const page = bundle[LOGIN_PAGE];
      if (page) page.fileName = 'index.html';
    },
  };
}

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

function authServerProxy(): Record<string, ProxyOptions> {
  const target = process.env.AUTH_PROXY_TARGET ?? 'http://localhost:3002';
  return Object.fromEntries(
    AUTH_SERVER_PATHS.map((prefix) => [
      prefix,
      { target, xfwd: true } satisfies ProxyOptions,
    ]),
  );
}

export default defineConfig(({ mode }) => {
  const isLogin = mode === LOGIN_MODE;

  return {
    plugins: [
      ...(isLogin ? [loginPage()] : []),
      themeInitScript(),
      // nginx serves the .br and .gz copies; the native apps load the files
      // from the device, and Android refuses x.js beside x.js.gz.
      ...(process.env.VITE_CLIENT === 'native' ? [] : [precompressedAssets()]),
      vue(),
      tailwindcss(),
      Components({
        dirs: ['src/common/components'],
        extensions: ['vue'],
        dts: true,
      }),
    ],
    // Lets vue-i18n tree-shake its legacy (Options) API, which the app never uses.
    define: {
      __APP_VERSION__: JSON.stringify(version),
      __VUE_I18N_FULL_INSTALL__: true,
      __VUE_I18N_LEGACY_API__: false,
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
      ...(isLogin && {
        outDir: 'dist-login',
        rollupOptions: { input: path.resolve(__dirname, LOGIN_PAGE) },
      }),
    },
    server: {
      host: '0.0.0.0',
      port: isLogin ? 5174 : 5173,
      // The Host header stays the login UI's, as the authorization server
      // expects behind Caddy.
      proxy: isLogin ? authServerProxy() : apiProxy(),
    },
  };
});
