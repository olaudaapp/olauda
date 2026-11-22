import type { CapacitorGlobal } from '@capacitor/core';

export type ClientPlatform = 'web' | 'ios' | 'android';

/** Built for the iOS and Android apps (`VITE_CLIENT=native`). */
export const isNativeApp: boolean = import.meta.env.VITE_CLIENT === 'native';

// The native apps' bridge defines `window.Capacitor` before the bundle runs.
// Reading it there, rather than importing @capacitor/core, keeps Capacitor
// out of the web bundle.
const bridge = isNativeApp
  ? (window as Window & { Capacitor?: CapacitorGlobal }).Capacitor
  : undefined;

/** The platform this build runs on, as the API names it. */
export const clientPlatform: ClientPlatform = isNativeApp
  ? bridge?.getPlatform() === 'ios'
    ? 'ios'
    : 'android'
  : 'web';

/** The version of this build, from `package.json`. */
export const appVersion: string = __APP_VERSION__;
