/// <reference types="vite/client" />

declare module 'lucide-original' {
  export * from '@lucide/vue';
}

declare module '*.vue' {
  const component: import('vue').DefineComponent<
    Record<string, never>,
    Record<string, never>,
    any
  >;
  export default component;
}

declare module 'virtual:built-in-subjects' {
  /** Normalized subject labels across all supported locales, built from courses.json. */
  const entries: ReadonlyArray<readonly [string, string]>;
  export default entries;
}

/** The app's version from `package.json`, set at build time. */
declare const __APP_VERSION__: string;
