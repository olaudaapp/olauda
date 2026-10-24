import { describe, expect, it } from 'vitest';
import { sessionDevice, sessionLocation } from './sessions';

const t = (key: string) => key;

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const MAC_CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36';

describe('sessionDevice', () => {
  it('names a phone by its browser and system', () => {
    expect(sessionDevice(IPHONE, t)).toEqual({
      browser: 'Apple Safari',
      os: 'iOS',
      kind: 'phone',
    });
  });

  it('takes a desktop system for a computer', () => {
    expect(sessionDevice(MAC_CHROME, t)).toEqual({
      browser: 'Google Chrome',
      os: 'macOS',
      kind: 'computer',
    });
  });

  it('falls back to unknown names without a user agent', () => {
    expect(sessionDevice(null, t)).toEqual({
      browser: 'account.sessions.unknown_browser',
      os: 'account.sessions.unknown_os',
      kind: 'unknown',
    });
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
