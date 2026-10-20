import { describe, expect, it } from 'vitest';
import type { Holiday } from '@/modules/schedule/types';
import { daysUntilSchoolHolidays, holidayOn, holidayRuns } from './holidays';

const autumn: Holiday = {
  kind: 'school',
  startDate: '2026-11-02',
  endDate: '2026-11-06',
  name: { de: 'Herbstferien', en: 'Autumn Holidays' },
};
const allSaints: Holiday = {
  kind: 'public',
  startDate: '2026-11-01',
  endDate: '2026-11-01',
  name: { de: 'Allerheiligen', en: 'All Saints’ Day' },
};
const unity: Holiday = {
  kind: 'public',
  startDate: '2026-10-03',
  endDate: '2026-10-03',
  name: { de: 'Tag der Deutschen Einheit', en: 'Day of German Unity' },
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
