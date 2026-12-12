export type AppStore = 'app-store' | 'google-play';

export interface StoreListing {
  store: AppStore;
  operatingSystem: 'iOS' | 'Android';
  url: string;
}

/**
 * The App Store listing's Apple ID (App Store Connect → App Information); the
 * App Store URL cannot be built from the bundle ID. Until it is set, the
 * homepage offers only Google Play and the web app.
 */
export const APP_STORE_ID: string | null = null;

const ANDROID_PACKAGE = 'com.olauda.app';

/** The listings the homepage links to, in the order their badges appear. */
export const STORE_LISTINGS: readonly StoreListing[] = [
  ...(APP_STORE_ID
    ? [
        {
          store: 'app-store',
          operatingSystem: 'iOS',
          url: `https://apps.apple.com/app/id${APP_STORE_ID}`,
        } as const,
      ]
    : []),
  {
    store: 'google-play',
    operatingSystem: 'Android',
    url: `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`,
  },
];

/** The store a phone or tablet installs apps from, or null for any other device. */
export function storeOfDevice({ userAgent, maxTouchPoints }: Navigator): AppStore | null {
  if (/Android/i.test(userAgent)) return 'google-play';
  if (/iPhone|iPad|iPod/.test(userAgent)) return 'app-store';
  // iPadOS asks for desktop sites and reports itself as a Mac; only its touch screen tells it apart.
  if (/Macintosh/.test(userAgent) && maxTouchPoints > 1) return 'app-store';
  return null;
}
