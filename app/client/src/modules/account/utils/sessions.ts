import type { IpLocation } from '@/api/schema';
import { parseUserAgent } from '@/common/utils/userAgent';

type Translate = (key: string) => string;

export type SessionDeviceKind = 'phone' | 'computer' | 'unknown';

// A type alias, not an interface, so it passes as named i18n values.
export type SessionDevice = {
  browser: string;
  os: string;
  kind: SessionDeviceKind;
};

/** The browser and system a session signed in from, named for display. */
export function sessionDevice(
  userAgent: string | null | undefined,
  t: Translate,
): SessionDevice {
  const parsed = parseUserAgent(userAgent);
  let kind: SessionDeviceKind = 'unknown';
  if (parsed.isMobile) kind = 'phone';
  else if (parsed.os) kind = 'computer';

  return {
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
