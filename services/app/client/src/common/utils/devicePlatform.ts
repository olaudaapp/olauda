/** What the device the app runs on calls for: its modifier keys and engine. */
export function devicePlatform() {
  const isBrowser = typeof window !== 'undefined';

  const nav = isBrowser ? window.navigator : ({} as Navigator);
  const ua = (isBrowser ? nav.userAgent : '').toLowerCase();
  const platform = (isBrowser ? nav.platform || '' : '').toLowerCase();

  const isMac = platform.includes('mac') || ua.includes('macintosh');

  // Every Chromium browser names itself Chrome; those on iOS are WebKit and don't.
  const isChromium = /chrome|chromium/.test(ua);

  const shortcutSymbol = isMac ? '⌘' : 'Ctrl';
  const optionSymbol = isMac ? '⌥' : 'Alt';
  const shiftSymbol = isMac ? '⇧' : 'Shift';

  return { isMac, isChromium, shortcutSymbol, optionSymbol, shiftSymbol };
}
