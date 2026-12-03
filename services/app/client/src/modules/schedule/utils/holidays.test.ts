import { describe, expect, it } from 'vitest';
import type { Holiday } from '@/modules/schedule/types';
import {
  daysUntilSchoolHolidays,
  holidayCountdown,
  holidayOn,
  holidayRuns,
  monthHolidaysOf,
} from './holidays';
import { monthIndexOf, schoolWeeksOf } from './monthWeeks';
import { SCHOOL_DAYS } from './weekday';

const autumn: Holiday = {
  kind: 'school',
  startDate: '2026-11-02',
  endDate: '2026-11-06',
  name: {
    de: 'Herbstferien',
    en: 'Autumn Holidays',
    es: 'Vacaciones de otoño',
    fr: 'Vacances d’automne',
    tr: 'Sonbahar Tatili',
  },
};
const allSaints: Holiday = {
  kind: 'public',
  startDate: '2026-11-01',
  endDate: '2026-11-01',
  name: {
    de: 'Allerheiligen',
    en: 'All Saints’ Day',
    es: 'Día de Todos los Santos',
    fr: 'Toussaint',
    tr: 'Azizler Günü',
  },
};
const unity: Holiday = {
  kind: 'public',
  startDate: '2026-10-03',
  endDate: '2026-10-03',
  name: {
    de: 'Tag der Deutschen Einheit',
    en: 'Day of German Unity',
    es: 'Día de la Unidad Alemana',
    fr: 'Jour de l’Unité allemande',
    tr: 'Alman Birliği Günü',
  },
};

describe('the holiday of a date', () => {
  it('covers both ends of its run', () => {
    expect(holidayOn([autumn], '2026-11-02')).toBe(autumn);
    expect(holidayOn([autumn], '2026-11-06')).toBe(autumn);
    expect(holidayOn([autumn], '2026-11-07')).toBeUndefined();
  });

  it('is the school holidays around a public holiday', () => {
    const christmas: Holiday = {
      ...autumn,
      startDate: '2026-12-23',
      endDate: '2027-01-08',
    };
    const newYear: Holiday = {
      ...unity,
      startDate: '2027-01-01',
      endDate: '2027-01-01',
    };
    expect(holidayOn([newYear, christmas], '2027-01-01')).toBe(christmas);
    expect(holidayOn([allSaints, unity], '2026-10-03')).toBe(unity);
  });
});

describe('holiday runs', () => {
  it('join days on the same holiday, even listed twice', () => {
    const listedAgain = { ...autumn, name: { ...autumn.name } };
    const holidays = new Map([
      [1, autumn],
      [2, listedAgain],
      [4, autumn],
      [5, unity],
    ]);
    expect(holidayRuns([1, 2, 3, 4, 5], (day) => holidays.get(day))).toEqual([
      { firstDay: 1, dayCount: 2, holiday: autumn },
      { firstDay: 4, dayCount: 1, holiday: autumn },
      { firstDay: 5, dayCount: 1, holiday: unity },
    ]);
  });
});

describe('the days off of a month', () => {
  /** Each day off by date, with its start/end edge and whether it starts a row run. */
  const daysOffOf = (date: Date, holidays: readonly Holiday[]) =>
    [...monthHolidaysOf(schoolWeeksOf(monthIndexOf(date)), holidays)].map(
      ([iso, { start, end, startsRowRun }]) => [iso, start, end, startsRowRun],
    );

  it('join next to each other in a row, whichever holidays they fall on', () => {
    const publicMonday: Holiday = {
      ...unity,
      startDate: '2026-11-16',
      endDate: '2026-11-16',
    };
    const shortBreak: Holiday = {
      ...autumn,
      startDate: '2026-11-17',
      endDate: '2026-11-18',
    };
    const loneFriday: Holiday = {
      ...unity,
      startDate: '2026-11-20',
      endDate: '2026-11-20',
    };
    expect(
      daysOffOf(new Date(2026, 10), [
        autumn,
        publicMonday,
        shortBreak,
        loneFriday,
      ]),
    ).toEqual([
      ['2026-11-02', 'round', 'join', true],
      ['2026-11-03', 'join', 'join', false],
      ['2026-11-04', 'join', 'join', false],
      ['2026-11-05', 'join', 'join', false],
      ['2026-11-06', 'join', 'round', false],
      ['2026-11-16', 'round', 'join', true],
      ['2026-11-17', 'join', 'join', false],
      ['2026-11-18', 'join', 'round', false],
      ['2026-11-20', 'round', 'round', true],
    ]);
  });

  it('cut off at the row edge when a streak spans across a weekend', () => {
    const twoWeeks: Holiday = {
      ...autumn,
      startDate: '2026-11-05',
      endDate: '2026-11-10',
    };
    expect(daysOffOf(new Date(2026, 10), [twoWeeks])).toEqual([
      ['2026-11-05', 'round', 'join', true],
      ['2026-11-06', 'join', 'cutoff', false],
      ['2026-11-09', 'cutoff', 'join', true],
      ['2026-11-10', 'join', 'round', false],
    ]);
  });

  it('fade out where the month breaks a week up', () => {
    const turnOfMonth: Holiday = {
      ...autumn,
      startDate: '2026-09-30',
      endDate: '2026-10-02',
    };
    expect(daysOffOf(new Date(2026, 8), [turnOfMonth])).toEqual([
      ['2026-09-30', 'round', 'fade', true],
    ]);
    expect(daysOffOf(new Date(2026, 9), [turnOfMonth])).toEqual([
      ['2026-10-01', 'fade', 'join', true],
      ['2026-10-02', 'join', 'round', false],
    ]);
  });
});

describe('days until the school holidays', () => {
  it('count to the next school holidays that have not begun', () => {
    const christmas: Holiday = {
      ...autumn,
      startDate: '2026-12-23',
      endDate: '2027-01-02',
    };
    const holidays = [unity, christmas, autumn];
    expect(daysUntilSchoolHolidays(holidays, new Date(2026, 9, 20, 15))).toBe(
      13,
    );
    expect(daysUntilSchoolHolidays(holidays, new Date(2026, 10, 2))).toBe(51);
    expect(daysUntilSchoolHolidays(holidays, new Date(2026, 11, 22, 23))).toBe(
      1,
    );
  });

  it('are unknown without school holidays ahead', () => {
    expect(
      daysUntilSchoolHolidays([unity, autumn], new Date(2026, 10, 3)),
    ).toBeNull();
  });
});

describe('the countdown of school holidays', () => {
  const countdown = (holiday: Holiday, today: Date) =>
    holidayCountdown(holiday, today, SCHOOL_DAYS);

  it('counts to their start before they begin', () => {
    expect(countdown(autumn, new Date(2026, 9, 20, 15))).toEqual({
      until: 'holidays',
      days: 13,
    });
    expect(countdown(autumn, new Date(2026, 10, 1))).toEqual({
      until: 'holidays',
      days: 1,
    });
  });

  it('counts to the first school day after them while they last', () => {
    // School starts again on Monday, November 9.
    expect(countdown(autumn, new Date(2026, 10, 2))).toEqual({
      until: 'school',
      days: 7,
    });
    expect(countdown(autumn, new Date(2026, 10, 6, 23))).toEqual({
      until: 'school',
      days: 3,
    });
    const endingSunday = { ...autumn, endDate: '2026-11-08' };
    expect(countdown(endingSunday, new Date(2026, 10, 8))).toEqual({
      until: 'school',
      days: 1,
    });
  });

  it('leaves out short and past holidays and public holidays', () => {
    const bridgeDays = { ...autumn, endDate: '2026-11-05' };
    expect(countdown(bridgeDays, new Date(2026, 9, 20))).toBeNull();
    expect(countdown(autumn, new Date(2026, 10, 7))).toBeNull();
    const longPublic = { ...autumn, kind: 'public' as const };
    expect(countdown(longPublic, new Date(2026, 9, 20))).toBeNull();
  });
});
