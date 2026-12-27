import type { AppPlatform, IpLocation, SessionInfo } from '@/api/schema';
import { parseUserAgent } from '@/common/utils/userAgent';

type Translate = (key: string) => string;

export type SessionDeviceKind = 'phone' | 'computer' | 'unknown';

// Type aliases, not interfaces, so they pass as named i18n values.
type SessionBrowser = {
  isApp: false;
  browser: string;
  os: string;
  kind: SessionDeviceKind;
};
type SessionNativeApp = { isApp: true; os: string; kind: SessionDeviceKind };
export type SessionDevice = SessionBrowser | SessionNativeApp;

const APP_SYSTEMS: Record<AppPlatform, string> = {
  ios: 'iOS',
  android: 'Android',
};

/**
 * The browser or Olauda app a session signed in from and its system, named
 * for display. An app's web view would pass for a browser by its user agent.
 */
export function sessionDevice(
  { app, userAgent }: Pick<SessionInfo, 'app' | 'userAgent'>,
  t: Translate,
): SessionDevice {
  if (app) return { isApp: true, os: APP_SYSTEMS[app.platform], kind: 'phone' };

  const parsed = parseUserAgent(userAgent);
  let kind: SessionDeviceKind = 'unknown';
  if (parsed.isMobile) kind = 'phone';
  else if (parsed.os) kind = 'computer';

  return {
    isApp: false,
    browser: parsed.browser ?? t('account.sessions.unknown_browser'),
    os: parsed.os ?? t('account.sessions.unknown_os'),
    kind,
  };
}

/** Where a session signed in from, as precise as the address allows. */
export function sessionLocation(
  location: IpLocation | null | undefined,
  t: Translate,
): string {
  const country = location?.country || t('account.sessions.unknown_location');
  return location?.city ? `${location.city}, ${country}` : country;
}
