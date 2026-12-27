import { describe, expect, it } from 'vitest';
import { sessionDevice, sessionLocation } from './sessions';

const t = (key: string) => key;

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const MAC_CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36';
// The apps' web views: an iPad's calls itself a Mac, Android's Chrome.
const IPAD_APP =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const ANDROID_APP =
  'Mozilla/5.0 (Linux; Android 16; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36';

const onTheWeb = (userAgent: string | null) => ({ userAgent, app: null });

describe('sessionDevice', () => {
  it('names a phone by its browser and system', () => {
    expect(sessionDevice(onTheWeb(IPHONE), t)).toEqual({
      isApp: false,
      browser: 'Apple Safari',
      os: 'iOS',
      kind: 'phone',
    });
  });

  it('takes a desktop system for a computer', () => {
    expect(sessionDevice(onTheWeb(MAC_CHROME), t)).toEqual({
      isApp: false,
      browser: 'Google Chrome',
      os: 'macOS',
      kind: 'computer',
    });
  });

  it('falls back to unknown names without a user agent', () => {
    expect(sessionDevice(onTheWeb(null), t)).toEqual({
      isApp: false,
      browser: 'account.sessions.unknown_browser',
      os: 'account.sessions.unknown_os',
      kind: 'unknown',
    });
  });

  it('names an app by what it is, not by its web view', () => {
    expect(
      sessionDevice(
        { userAgent: IPAD_APP, app: { platform: 'ios', version: null } },
        t,
      ),
    ).toEqual({ isApp: true, os: 'iOS', kind: 'phone' });
    expect(
      sessionDevice(
        {
          userAgent: ANDROID_APP,
          app: { platform: 'android', version: '2026.1227.5' },
        },
        t,
      ),
    ).toEqual({ isApp: true, os: 'Android', kind: 'phone' });
  });
});

describe('sessionLocation', () => {
  it('puts the city before the country', () => {
    expect(sessionLocation({ city: 'Berlin', country: 'Germany' }, t)).toBe(
      'Berlin, Germany',
    );
  });

  it('shows the country alone without a city', () => {
    expect(sessionLocation({ city: null, country: 'Germany' }, t)).toBe(
      'Germany',
    );
  });

  it('says the location is unknown without a lookup', () => {
    expect(sessionLocation(null, t)).toBe('account.sessions.unknown_location');
  });
});
