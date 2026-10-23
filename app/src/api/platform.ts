import { Capacitor } from '@capacitor/core';

export type ClientPlatform = 'web' | 'ios' | 'android';

/** Built for the iOS and Android apps (`VITE_CLIENT=native`). */
export const isNativeApp: boolean = import.meta.env.VITE_CLIENT === 'native';

/** The platform this build runs on, as the API and analytics name it. */
export const clientPlatform: ClientPlatform = isNativeApp
  ? Capacitor.getPlatform() === 'ios'
    ? 'ios'
    : 'android'
  : 'web';

/** The version of this build, from `package.json`. */
export const appVersion: string = __APP_VERSION__;
