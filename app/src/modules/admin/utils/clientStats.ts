import type { BrowserOpens } from '@/api/schema';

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
