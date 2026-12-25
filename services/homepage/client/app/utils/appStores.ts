export type AppStore = 'app-store' | 'google-play';

export interface StoreListing {
  store: AppStore;
  operatingSystem: 'iOS' | 'Android';
  /** The listing's canonical address, for structured data. */
  url: string;
  /** Where the badge leads; the App Store's carries the campaign that App Store Connect counts its downloads under. */
  badgeUrl: string;
}

/** The App Store listing's Apple ID (App Store Connect → App Information); its URL cannot be built from the bundle ID. */
export const APP_STORE_ID = '6846534482';

const ANDROID_PACKAGE = 'com.olauda.app';

const GOOGLE_PLAY_URL = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`;

/** The listings the homepage links to, in the order their badges appear. */
export const STORE_LISTINGS: readonly StoreListing[] = [
  {
    store: 'app-store',
    operatingSystem: 'iOS',
    url: `https://apps.apple.com/app/id${APP_STORE_ID}`,
    badgeUrl: `https://apps.apple.com/app/apple-store/id${APP_STORE_ID}?pt=129982718&ct=olauda-homepage&mt=8`,
  },
  {
    store: 'google-play',
    operatingSystem: 'Android',
    url: GOOGLE_PLAY_URL,
    badgeUrl: GOOGLE_PLAY_URL,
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
