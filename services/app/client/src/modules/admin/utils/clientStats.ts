import type {
  AppPlatform,
  BrowserKind,
  BrowserOpens,
  ClientPlatform,
  DeviceKind,
} from '@/api/schema';

export const DEVICE_LABELS: Record<DeviceKind, string> = {
  phone: 'Phone',
  tablet: 'Tablet',
  desktop: 'Computer',
};

export const PLATFORM_LABELS: Record<ClientPlatform | AppPlatform, string> = {
  web: 'Web',
  ios: 'iOS',
  android: 'Android',
};

export const BROWSER_LABELS: Record<BrowserKind, string> = {
  chrome: 'Chrome',
  safari: 'Safari',
  firefox: 'Firefox',
  edge: 'Edge',
  samsung_internet: 'Samsung Internet',
  opera: 'Opera',
  other: 'Other',
};

/** The browsers that were used, most used first, with the rest of them last. */
export function rankedBrowsers(browsers: readonly BrowserOpens[]) {
  return browsers
    .filter(({ opens }) => opens > 0)
    .toSorted(
      (a, b) =>
        Number(a.browser === 'other') - Number(b.browser === 'other') ||
        b.opens - a.opens,
    );
}
