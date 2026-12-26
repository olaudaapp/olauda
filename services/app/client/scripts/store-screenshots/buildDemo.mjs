/*
 * Builds the web part of the iOS app for the App Store screenshots: the app as
 * it ships, with the made-up class (`demoApp.mjs`) in front of it. Followed by
 * `cap sync ios`, like any iOS build (`pnpm build:ios:demo`).
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { API_PATH, AUTH_PATH, GROUP_PICTURE_URL } from './demoClass.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const DEMO_FILE = 'demo/app.js';

process.env.VITE_API_URL = API_PATH;
process.env.VITE_AUTH_URL = AUTH_PATH;

/** Bundled on its own, so it runs before any module of the app. */
async function bundleDemo() {
  const [{ output }] = await build({
    root,
    configFile: false,
    publicDir: false,
    logLevel: 'warn',
    build: {
      write: false,
      lib: {
        entry: fileURLToPath(new URL('./demoApp.mjs', import.meta.url)),
        formats: ['iife'],
        name: 'demoApp',
      },
    },
  });
  return output[0].code;
}

function demoClass() {
  return {
    name: 'store-screenshots-demo-class',
    transformIndexHtml: {
      order: 'post',
      handler: () => [
        {
          tag: 'script',
          attrs: { src: `/${DEMO_FILE}` },
          injectTo: 'head-prepend',
        },
      ],
    },
    async generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: DEMO_FILE,
        source: await bundleDemo(),
      });
      this.emitFile({
        type: 'asset',
        fileName: GROUP_PICTURE_URL.slice(1),
        source: await readFile(new URL('./groupPicture.jpg', import.meta.url)),
      });
    },
  };
}

await build({ root, mode: 'ios', plugins: [demoClass()] });
