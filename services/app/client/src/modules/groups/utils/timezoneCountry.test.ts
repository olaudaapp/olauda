import { describe, expect, it } from 'vitest';
import { countryCodeFromTimeZone } from './timezoneCountry';

describe('countryCodeFromTimeZone', () => {
  it('maps known European and global IANA time zones to ISO country codes', () => {
    expect(countryCodeFromTimeZone('Europe/Berlin')).toBe('DE');
    expect(countryCodeFromTimeZone('Europe/Vienna')).toBe('AT');
    expect(countryCodeFromTimeZone('Europe/Zurich')).toBe('CH');
    expect(countryCodeFromTimeZone('Europe/Istanbul')).toBe('TR');
    expect(countryCodeFromTimeZone('America/Lima')).toBe('PE');
  });

  it('returns null for unknown or empty time zones', () => {
    expect(countryCodeFromTimeZone('UTC')).toBeNull();
    expect(countryCodeFromTimeZone('')).toBeNull();
    expect(countryCodeFromTimeZone(undefined)).toBeNull();
  });
});
