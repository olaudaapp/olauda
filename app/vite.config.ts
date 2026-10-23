import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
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
    build: isLogin
      ? {
          outDir: 'dist-login',
          rollupOptions: { input: path.resolve(__dirname, LOGIN_PAGE) },
        }
      : {},
    server: {
      host: '0.0.0.0',
      port: isLogin ? 5174 : 5173,
      // The Host header stays the login UI's, as the authorization server
      // expects behind Caddy.
      proxy: isLogin ? authServerProxy() : apiProxy(),
    },
  };
});
