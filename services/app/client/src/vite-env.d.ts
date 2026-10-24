/// <reference types="vite/client" />

import type { DefineComponent } from 'vue';

declare module '*.vue' {
  const component: DefineComponent<
    Record<string, never>,
    Record<string, never>,
    any
  >;
  export default component;
}

declare global {
  /** The app's version from `package.json`, set at build time. */
  const __APP_VERSION__: string;
}
