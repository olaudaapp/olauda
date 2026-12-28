import { describe, expect, it } from 'vitest';
import type { AbWeeks } from '@/modules/schedule/types';
import { abWeekOf, freeAbWeek, takesPlaceIn, withAbWeek } from './abWeeks';

const fromNovember: AbWeeks = [{ from: '2026-11-02', week: 'A' }];

describe('abWeekOf', () => {
  it('alternates from the known week, both ways', () => {
    const weekOf = (monday: string) => abWeekOf(fromNovember, monday);

    expect(weekOf('2026-11-02')).toBe('A');
    expect(weekOf('2026-11-09')).toBe('B');
    // Across the end of summer time.
    expect(weekOf('2026-10-19')).toBe('A');
    expect(weekOf('2026-10-12')).toBe('B');
    // The year has a week 53, which counts like any other.
    expect(weekOf('2026-12-28')).toBe('A');
    expect(weekOf('2027-01-04')).toBe('B');
  });

  it('starts anew at another known week', () => {
    const abWeeks: AbWeeks = [
      ...fromNovember,
      { from: '2027-01-11', week: 'B' },
    ];

    expect(abWeekOf(abWeeks, '2027-01-04')).toBe('B');
    expect(abWeekOf(abWeeks, '2027-01-11')).toBe('B');
    expect(abWeekOf(abWeeks, '2027-01-18')).toBe('A');
  });

  it('is unknown without any known week', () => {
    expect(abWeekOf(null, '2026-11-02')).toBeNull();
    expect(abWeekOf([], '2026-11-02')).toBeNull();
  });
});

describe('withAbWeek', () => {
  it('sets the first known week', () => {
    expect(withAbWeek([], '2026-11-09', 'B')).toEqual([
      { from: '2026-11-09', week: 'B' },
    ]);
    expect(withAbWeek(fromNovember, '2026-11-02', 'B')).toEqual([
      { from: '2026-11-02', week: 'B' },
    ]);
  });

  it('changes the weeks after it, but none that was set before', () => {
    const abWeeks = withAbWeek(
      [...fromNovember, { from: '2027-01-11', week: 'B' }],
      '2026-11-16',
      'B',
    );

    expect(abWeekOf(abWeeks, '2026-11-09')).toBe('B');
    expect(abWeekOf(abWeeks, '2026-11-16')).toBe('B');
    expect(abWeekOf(abWeeks, '2026-11-23')).toBe('A');
    expect(abWeekOf(abWeeks, '2027-01-11')).toBe('B');
  });

  it('leaves nothing behind once a week is what it was', () => {
    const changed = withAbWeek(fromNovember, '2026-11-16', 'B');

    expect(changed).toHaveLength(2);
    expect(withAbWeek(changed, '2026-11-16', 'A')).toEqual(fromNovember);
  });
});

describe('takesPlaceIn', () => {
  it('keeps a lesson to its week', () => {
    expect(takesPlaceIn({ abWeek: 'A' }, 'A')).toBe(true);
    expect(takesPlaceIn({ abWeek: 'A' }, 'B')).toBe(false);
    expect(takesPlaceIn({ abWeek: null }, 'B')).toBe(true);
  });

  it('shows every lesson where the week is not known', () => {
    expect(takesPlaceIn({ abWeek: 'A' }, null)).toBe(true);
  });
});

describe('freeAbWeek', () => {
  it('is the week no lesson takes', () => {
    expect(freeAbWeek([{ abWeek: 'A' }])).toBe('B');
    expect(freeAbWeek([{ abWeek: 'B' }, { abWeek: 'B' }])).toBe('A');
  });

  it('is none once both weeks are taken', () => {
    expect(freeAbWeek([{ abWeek: 'A' }, { abWeek: 'B' }])).toBeNull();
    expect(freeAbWeek([{ abWeek: 'A' }, { abWeek: null }])).toBeNull();
    expect(freeAbWeek([{ abWeek: null }])).toBeNull();
    expect(freeAbWeek([])).toBeNull();
  });
});
