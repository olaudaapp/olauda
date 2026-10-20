import { describe, expect, it } from 'vitest';
import type { HolidaySubdivisionDto } from '@/api/schema';
import {
  isSameHolidayRegion,
  subdivisionLevels,
  subdivisionPath,
} from './holidayRegions';

const place = (
  code: string,
  children: HolidaySubdivisionDto[] = [],
): HolidaySubdivisionDto => ({
  code,
  name: { de: code, en: code },
  category: null,
  children,
});

const tegerfelden = place('CH-AG-ZZ-TE');
const zurzach = place('CH-AG-ZZ', [tegerfelden]);
const aargau = place('CH-AG', [zurzach]);
const zurich = place('CH-ZH');
const cantons = [aargau, zurich];

describe('subdivision path', () => {
  it('leads from the top down to the place', () => {
    expect(subdivisionPath(cantons, 'CH-AG-ZZ-TE')).toEqual([
      aargau,
      zurzach,
      tegerfelden,
    ]);
    expect(subdivisionPath(cantons, 'CH-ZH')).toEqual([zurich]);
    expect(subdivisionPath(cantons, 'CH-BE')).toEqual([]);
  });
});

describe('subdivision levels', () => {
  it('offer the top level until a place is picked', () => {
    expect(subdivisionLevels(cantons, null)).toEqual([
      { choices: cantons, picked: undefined },
    ]);
  });

  it('offer the places inside each pick', () => {
    expect(subdivisionLevels(cantons, 'CH-AG-ZZ')).toEqual([
      { choices: cantons, picked: aargau },
      { choices: [zurzach], picked: zurzach },
      { choices: [tegerfelden], picked: undefined },
    ]);
    expect(subdivisionLevels(cantons, 'CH-ZH')).toEqual([
      { choices: cantons, picked: zurich },
    ]);
  });

  it('are none for a country without subdivisions', () => {
    expect(subdivisionLevels([], null)).toEqual([]);
  });
});

describe('same holiday region', () => {
  it('treats a missing place like an empty one', () => {
    expect(
      isSameHolidayRegion(
        { country: 'BE', group: 'BE-NL' },
        { country: 'BE', subdivision: null, group: 'BE-NL' },
      ),
    ).toBe(true);
    expect(isSameHolidayRegion({ country: 'BE' }, null)).toBe(false);
    expect(isSameHolidayRegion(null, null)).toBe(true);
  });
});
