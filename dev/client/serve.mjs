/*
 * One of the web apps on its own Vite server, configured as always plus the
 * dev tools. The clients themselves know nothing of them, so nothing here can
 * end up in a build: serve.mjs <app|auth> [--port-offset=N]
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { stackConfig } from '../config.mjs';

const {
  positionals: [name],
  values,
} = parseArgs({
  allowPositionals: true,
  options: { 'port-offset': { type: 'string', default: '0' } },
});
const config = stackConfig(Number(values['port-offset']));
const local = (port) => `http://127.0.0.1:${port}`;

const APPS = {
  app: {
    port: config.ports.app,
    env: {
      VITE_API_URL: '/api',
      API_PROXY_TARGET: local(config.ports.api),
      VITE_APP_URL: config.appOrigin,
      VITE_AUTH_URL: config.authOrigin,
    },
  },
  auth: {
    port: config.ports.authClient,
    env: {
      VITE_AUTH_URL: '',
      AUTH_PROXY_TARGET: local(config.ports.auth),
      VITE_APP_URL: config.appOrigin,
    },
  },
};

const { port, env } = APPS[name];
const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  `../../services/${name}/client`,
);
process.chdir(root);
Object.assign(process.env, env);

const devTools = {
  name: 'olauda-dev-tools',
  transformIndexHtml: () => [
    // First of all, so the app already starts with the chosen clock.
    {
      tag: 'script',
      attrs: { src: '/__dev/browser.js' },
      injectTo: 'head-prepend',
    },
    {
      tag: 'script',
      attrs: { type: 'module', src: '/__dev/panel.mjs' },
      injectTo: 'body',
    },
  ],
};

const vite = await import(
  pathToFileURL(path.join(root, 'node_modules/vite/dist/node/index.js')).href
);
const server = await vite.createServer({
  root,
  logLevel: 'warn',
  plugins: [devTools],
  server: {
    // The dev tools let anyone in as anyone, so nothing outside may reach
    // them. Sign-in needs `localhost` anyway.
    host: '127.0.0.1',
    port,
    strictPort: true,
    proxy: {
      '/__dev': { target: local(config.ports.control), changeOrigin: true },
    },
  },
});
await server.listen();
process.send?.('listening');
