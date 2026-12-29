import { describe, expect, it } from 'vitest';
import type { Holiday } from '@/modules/schedule/types';
import {
  areHolidays,
  daysUntilSchool,
  freeDaysAround,
  schoolWeekFrom,
} from './freeDays';
import { isoDate } from '@/common/utils/isoDate';

const WEEKDAYS = [1, 2, 3, 4, 5];

const holiday = (
  startDate: string,
  endDate: string,
  kind: Holiday['kind'] = 'school',
): Holiday => ({
  kind,
  startDate,
  endDate,
  name: {
    de: 'Ferien',
    en: 'Holidays',
    es: 'Vacaciones',
    fr: 'Vacances',
    tr: 'Tatil',
  },
  addedByGroup: false,
});

// Wednesday, December 23 to Saturday, January 2.
const christmas = holiday('2026-12-23', '2027-01-02');

describe('schoolWeekFrom', () => {
  const mondayFor = (month: number, day: number) =>
    isoDate(
      schoolWeekFrom(new Date(2026, month - 1, day), [christmas], WEEKDAYS),
    );

  it('is this week while it still has school', () => {
    expect(mondayFor(12, 16)).toBe('2026-12-14');
    expect(mondayFor(12, 22)).toBe('2026-12-21');
  });

  it('is the week school starts again in at the weekend and in the holidays', () => {
    expect(mondayFor(12, 19)).toBe('2026-12-21');
    expect(mondayFor(12, 23)).toBe('2027-01-04');
  });
});

describe('freeDaysAround', () => {
  it('finds none on a school day', () => {
    expect(
      freeDaysAround(new Date(2026, 11, 22), [christmas], WEEKDAYS),
    ).toBeNull();
  });

  it('runs holidays on through the weekend after them', () => {
    expect(
      freeDaysAround(new Date(2026, 11, 24), [christmas], WEEKDAYS),
    ).toEqual({
      start: '2026-12-23',
      end: '2027-01-03',
      dayCount: 12,
      schoolDaysOff: 8,
    });
  });

  it('takes a weekend on its own as free, but not as holidays', () => {
    const weekend = freeDaysAround(new Date(2026, 10, 14), [], WEEKDAYS);
    expect(weekend).toMatchObject({ dayCount: 2, schoolDaysOff: 0 });
    expect(areHolidays(weekend!)).toBe(false);
  });

  it('tells holidays from a long weekend', () => {
    const easter = [
      holiday('2026-04-03', '2026-04-03', 'public'),
      holiday('2026-04-06', '2026-04-06', 'public'),
    ];
    const longWeekend = freeDaysAround(new Date(2026, 3, 4), easter, WEEKDAYS);
    expect(longWeekend).toMatchObject({ dayCount: 4, schoolDaysOff: 2 });
    expect(areHolidays(longWeekend!)).toBe(false);

    const inHolidays = freeDaysAround(
      new Date(2026, 11, 24),
      [christmas],
      WEEKDAYS,
    );
    expect(areHolidays(inHolidays!)).toBe(true);
  });

  it('is no holidays for a group with school on few days', () => {
    const days = freeDaysAround(new Date(2026, 10, 12), [], [1]);
    expect(days).toMatchObject({ dayCount: 6, schoolDaysOff: 0 });
    expect(areHolidays(days!)).toBe(false);
  });

  it('counts the days until there is school again', () => {
    const days = freeDaysAround(new Date(2026, 11, 24), [christmas], WEEKDAYS)!;
    expect(daysUntilSchool(days, '2026-12-24')).toBe(11);
    expect(daysUntilSchool(days, '2027-01-03')).toBe(1);
  });
});
