import { describe, expect, it } from 'vitest';
import type { Holiday } from '@/modules/schedule/types';
import {
  daysUntilSchoolHolidays,
  holidayCountdown,
  holidayOn,
  isFirstSchoolDaySince,
  monthHolidaysOf,
  takesSchool,
} from './holidays';
import { monthIndexOf, schoolWeeksOf } from './monthWeeks';
import { DEFAULT_SCHOOL_DAYS } from './weekday';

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
  addedByGroup: false,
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
  addedByGroup: false,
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
  addedByGroup: false,
};

const studyDay: Holiday = {
  kind: 'school',
  startDate: '2026-11-13',
  endDate: '2026-11-13',
  name: {
    de: 'Studientag',
    en: 'Studientag',
    es: 'Studientag',
    fr: 'Studientag',
    tr: 'Studientag',
  },
  addedByGroup: true,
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

  it('is the day off the group added, whatever else falls on it', () => {
    const trip = {
      ...studyDay,
      startDate: '2026-11-04',
      endDate: '2026-11-04',
    };
    expect(holidayOn([autumn, trip], '2026-11-04')).toBe(trip);
    expect(holidayOn([autumn, trip], '2026-11-05')).toBe(autumn);
  });
});

describe('whether a holiday takes school', () => {
  it('depends on the weekdays with school it covers', () => {
    // Day of German Unity 2026 is a Saturday.
    expect(takesSchool(unity, DEFAULT_SCHOOL_DAYS)).toBe(false);
    expect(takesSchool(unity, [1, 2, 6])).toBe(true);
    expect(takesSchool(autumn, DEFAULT_SCHOOL_DAYS)).toBe(true);
    // From a Monday to a Friday.
    expect(takesSchool(autumn, [6])).toBe(false);
    expect(takesSchool({ ...autumn, endDate: '2026-11-15' }, [7])).toBe(true);
  });
});

describe('the first school day since a date', () => {
  const isFirst = (since: string, date: string) =>
    isFirstSchoolDaySince(since, date, DEFAULT_SCHOOL_DAYS, [autumn]);

  it('is that day itself, or the first one after what is free', () => {
    expect(isFirst('2026-10-28', '2026-10-28')).toBe(true);
    expect(isFirst('2026-10-28', '2026-10-29')).toBe(false);
    // From a Saturday over the holidays to the Monday after them.
    expect(isFirst('2026-10-31', '2026-10-31')).toBe(false);
    expect(isFirst('2026-10-31', '2026-11-04')).toBe(false);
    expect(isFirst('2026-10-31', '2026-11-09')).toBe(true);
    expect(isFirst('2026-10-31', '2026-11-10')).toBe(false);
    expect(isFirst('2026-10-28', '2026-10-27')).toBe(false);
  });
});

describe('the days off of a month', () => {
  /** Each day off by date, with its start/end edge and whether it carries the holiday's name. */
  const daysOffOf = (
    date: Date,
    holidays: readonly Holiday[],
    schoolDays = DEFAULT_SCHOOL_DAYS,
  ) =>
    [
      ...monthHolidaysOf(
        schoolWeeksOf(monthIndexOf(date), schoolDays, () => true),
        holidays,
      ),
    ].map(([iso, { start, end, isNamed }]) => [iso, start, end, isNamed]);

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
      ['2026-11-17', 'join', 'join', true],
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

  it('each carry their own name side by side', () => {
    const publicThursday: Holiday = {
      ...unity,
      startDate: '2026-11-12',
      endDate: '2026-11-12',
    };
    expect(daysOffOf(new Date(2026, 10), [studyDay, publicThursday])).toEqual([
      ['2026-11-12', 'round', 'join', true],
      ['2026-11-13', 'join', 'round', true],
    ]);
  });

  it('join and cut off along whichever weekdays have school', () => {
    const longWeekend: Holiday = {
      ...autumn,
      startDate: '2026-11-13',
      endDate: '2026-11-17',
    };
    // No school on Mondays, but on Saturdays.
    expect(
      daysOffOf(new Date(2026, 10), [longWeekend], [2, 3, 4, 5, 6]),
    ).toEqual([
      ['2026-11-13', 'round', 'join', true],
      ['2026-11-14', 'join', 'cutoff', false],
      ['2026-11-17', 'cutoff', 'round', true],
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

  it('pass over a single day off the group added, but not its own holidays', () => {
    const ownBreak = { ...studyDay, endDate: '2026-11-20' };
    const today = new Date(2026, 10, 10);
    expect(daysUntilSchoolHolidays([studyDay], today)).toBeNull();
    expect(daysUntilSchoolHolidays([ownBreak], today)).toBe(3);
  });

  it('are unknown without school holidays ahead', () => {
    expect(
      daysUntilSchoolHolidays([unity, autumn], new Date(2026, 10, 3)),
    ).toBeNull();
  });
});

describe('the countdown of school holidays', () => {
  const countdown = (holiday: Holiday, today: Date) =>
    holidayCountdown(holiday, today, DEFAULT_SCHOOL_DAYS);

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
