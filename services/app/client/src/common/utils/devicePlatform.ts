/** What the device the app runs on calls for: its modifier keys, system and engine. */
export function devicePlatform() {
  const isBrowser = typeof window !== 'undefined';

  const nav = isBrowser ? window.navigator : ({} as Navigator);
  const ua = (isBrowser ? nav.userAgent : '').toLowerCase();
  const platform = (isBrowser ? nav.platform || '' : '').toLowerCase();

  const isMac = platform.includes('mac') || ua.includes('macintosh');
  // The Android app's web view names Android too.
  const isAndroid = ua.includes('android');
  // iPadOS Safari names itself a Mac; only its touch screen tells it apart.
  const isIos =
    /iphone|ipad|ipod/.test(ua) ||
    (ua.includes('macintosh') && (nav.maxTouchPoints ?? 0) > 1);

  // Every Chromium browser names itself Chrome; those on iOS are WebKit and don't.
  const isChromium = /chrome|chromium/.test(ua);

  const shortcutSymbol = isMac ? '⌘' : 'Ctrl';
  const optionSymbol = isMac ? '⌥' : 'Alt';
  const shiftSymbol = isMac ? '⇧' : 'Shift';

  return {
    isMac,
    isAndroid,
    isIos,
    isChromium,
    shortcutSymbol,
    optionSymbol,
    shiftSymbol,
  };
}
