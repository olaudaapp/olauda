import { describe, expect, it } from 'vitest';
import {
  firstDayOfMonth,
  monthIndexOf,
  monthRowOf,
  schoolWeeksOf,
} from './monthWeeks';
import { isoDate } from '@/common/utils/isoDate';
import { DEFAULT_SCHOOL_DAYS } from './weekday';

const october2026 = monthIndexOf(new Date(2026, 9, 21));

/** Each row's school days of the month, by their day of the month. */
const daysInMonthOf = (
  month: number,
  schoolDays = DEFAULT_SCHOOL_DAYS,
  hasSchoolOn = (_: string) => true,
) =>
  schoolWeeksOf(month, schoolDays, hasSchoolOn).map((week) =>
    week.days
      .filter((day) => day.inMonth && day.hasSchool)
      .map((day) => day.date.getDate()),
  );

describe('month weeks', () => {
  it('counts months on across the turn of a year', () => {
    expect(isoDate(firstDayOfMonth(october2026))).toBe('2026-10-01');
    expect(isoDate(firstDayOfMonth(october2026 + 3))).toBe('2027-01-01');
    expect(isoDate(firstDayOfMonth(october2026 - 10))).toBe('2025-12-01');
    expect(monthIndexOf(new Date(2027, 0, 31))).toBe(october2026 + 3);
  });

  it('lays out a month in rows of its school days', () => {
    expect(daysInMonthOf(october2026)).toEqual([
      [1, 2],
      [5, 6, 7, 8, 9],
      [12, 13, 14, 15, 16],
      [19, 20, 21, 22, 23],
      [26, 27, 28, 29, 30],
    ]);
    expect(daysInMonthOf(october2026, [1, 2, 6])).toEqual([
      [3],
      [5, 6, 10],
      [12, 13, 17],
      [19, 20, 24],
      [26, 27, 31],
    ]);
  });

  it('knows the weeks that have school on a weekday others do not', () => {
    const saturdaysUntilMidOctober = (date: string) =>
      date < '2026-10-12' || new Date(`${date}T12:00`).getDay() !== 6;
    expect(
      daysInMonthOf(october2026, [1, 6], saturdaysUntilMidOctober),
    ).toEqual([[3], [5, 10], [12], [19], [26]]);
  });

  it('keeps the days of a week shared with the month before, marked', () => {
    const [firstWeek] = schoolWeeksOf(
      october2026,
      DEFAULT_SCHOOL_DAYS,
      () => true,
    );
    expect(firstWeek?.monday).toBe('2026-09-28');
    expect(firstWeek?.days.map((day) => [day.iso, day.inMonth])).toEqual([
      ['2026-09-28', false],
      ['2026-09-29', false],
      ['2026-09-30', false],
      ['2026-10-01', true],
      ['2026-10-02', true],
    ]);
  });

  it('leaves out a week whose school days all lie in another month', () => {
    // August 2026 starts on a Saturday and ends on a Monday.
    const august2026 = october2026 - 2;
    expect(daysInMonthOf(august2026)[0]).toEqual([3, 4, 5, 6, 7]);
    expect(daysInMonthOf(august2026).at(-1)).toEqual([31]);
    // November 2026 starts on a Sunday.
    const [firstWeek] = schoolWeeksOf(
      october2026 + 1,
      DEFAULT_SCHOOL_DAYS,
      () => true,
    );
    expect(firstWeek?.monday).toBe('2026-11-02');
  });

  it('finds the row of a day in its own month', () => {
    expect(monthRowOf(new Date(2026, 8, 30))).toEqual({
      month: october2026 - 1,
      monday: '2026-09-28',
    });
    expect(monthRowOf(new Date(2026, 9, 2))).toEqual({
      month: october2026,
      monday: '2026-09-28',
    });
  });
});
