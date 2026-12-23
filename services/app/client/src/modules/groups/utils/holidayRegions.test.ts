import { describe, expect, it } from 'vitest';
import type { HolidaySubdivisionDto } from '@/api/schema';
import {
  holidayRegionName,
  isSameHolidayRegion,
  selectableGroups,
  subdivisionLevels,
  subdivisionPath,
} from './holidayRegions';

const place = (
  code: string,
  children: HolidaySubdivisionDto[] = [],
  groups: string[] = [],
): HolidaySubdivisionDto => ({
  code,
  name: { de: code, en: code, es: code, fr: code, tr: code },
  category: null,
  groups,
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

describe('selectable groups', () => {
  const group = (code: string) => ({ code, name: place(code).name });
  const codes = (
    subdivisions: HolidaySubdivisionDto[],
    groups: string[],
    picked: string | null,
  ) =>
    selectableGroups({ subdivisions, groups: groups.map(group) }, picked).map(
      ({ code }) => code,
    );

  it('offer a school type only in its own state', () => {
    const types = ['DE-MV-ABS', 'DE-MV-BBS'];
    const states = [place('DE-BE'), place('DE-MV', [], types)];
    expect(codes(states, types, 'DE-BE')).toEqual([]);
    expect(codes(states, types, 'DE-MV')).toEqual(types);
    expect(codes(states, types, null)).toEqual([]);
  });

  it('offer a region across provinces before one is picked', () => {
    const regions = ['NL-MI', 'NL-NO'];
    const town = place('NL-UT-UT', [], ['NL-MI']);
    const provinces = [
      place('NL-UT', [town], regions),
      place('NL-GE', [], regions),
    ];
    expect(codes(provinces, regions, null)).toEqual(regions);
    expect(codes(provinces, regions, 'NL-UT-UT')).toEqual(['NL-MI']);
  });

  it('offer every group of a country without subdivisions', () => {
    expect(codes([], ['BE-FR', 'BE-NL'], null)).toEqual(['BE-FR', 'BE-NL']);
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

describe('holiday region name', () => {
  const switzerland = {
    code: 'CH',
    name: {
      de: 'Schweiz',
      en: 'Switzerland',
      es: 'Suiza',
      fr: 'Suisse',
      tr: 'İsviçre',
    },
  };
  it('names the deepest subdivision first', () => {
    expect(
      holidayRegionName(
        { country: 'CH', subdivision: 'CH-AG-ZZ', group: 'CH-N' },
        [switzerland],
        cantons,
      ),
    ).toEqual(zurzach.name);
  });

  it('falls back to the country', () => {
    expect(
      holidayRegionName(
        { country: 'CH', group: 'CH-N' },
        [switzerland],
        cantons,
      ),
    ).toEqual(switzerland.name);
  });

  it('is none before the names have loaded', () => {
    expect(
      holidayRegionName({ country: 'CH', subdivision: 'CH-AG' }, [], []),
    ).toBeNull();
  });
});
