import { describe, expect, it } from 'vitest';
import {
  dateOfPage,
  dayOfDate,
  dayOfPage,
  onlyWeek,
  pageBeside,
  pageInWeek,
  pageOf,
  pageOfDate,
  schoolPageFrom,
  weekOfPage,
  weekStartOf,
} from './schedulePages';
import { isoDate } from '@/common/utils/isoDate';
import { DEFAULT_SCHOOL_DAYS } from './weekday';

const firstMonday = new Date(2026, 9, 12);
/** Saturdays had school until this week. */
const schoolDaysOf = (week: number) =>
  week < 0 ? [...DEFAULT_SCHOOL_DAYS, 6] : DEFAULT_SCHOOL_DAYS;

describe('schedule pages', () => {
  it('counts weeks from the first Monday, also backwards', () => {
    expect(isoDate(weekStartOf(firstMonday, 1))).toBe('2026-10-19');
    expect(isoDate(weekStartOf(firstMonday, -1))).toBe('2026-10-05');
  });

  it('gives each day of a week a page', () => {
    const wednesday = pageOf(1, 3);
    expect(weekOfPage(wednesday)).toBe(1);
    expect(dayOfPage(wednesday)).toBe(3);
    expect(isoDate(dateOfPage(firstMonday, wednesday))).toBe('2026-10-21');

    const sunday = pageOf(-1, 7);
    expect(weekOfPage(sunday)).toBe(-1);
    expect(dayOfPage(sunday)).toBe(7);
    expect(isoDate(dateOfPage(firstMonday, sunday))).toBe('2026-10-11');
    expect(pageOfDate(firstMonday, new Date(2026, 9, 11, 15))).toBe(sunday);
  });

  it('turns only to days with school, whichever a week has', () => {
    const monday = pageOf(0, 1);
    expect(pageBeside(monday, -1, schoolDaysOf)).toBe(pageOf(-1, 6));
    expect(pageBeside(pageOf(-1, 6), 1, schoolDaysOf)).toBe(monday);
    expect(pageBeside(pageOf(0, 5), 1, schoolDaysOf)).toBe(pageOf(1, 1));
  });

  it('shows a day without school on the next one with it', () => {
    expect(schoolPageFrom(pageOf(0, 5), 1, schoolDaysOf)).toBe(pageOf(0, 5));
    expect(schoolPageFrom(pageOf(0, 6), 1, schoolDaysOf)).toBe(pageOf(1, 1));
    expect(schoolPageFrom(pageOf(-1, 6), 1, schoolDaysOf)).toBe(pageOf(-1, 6));
  });

  it('ends on both sides of an only week', () => {
    const week = onlyWeek([1, 2, 4]);
    expect(pageBeside(pageOf(0, 2), 1, week)).toBe(pageOf(0, 4));
    expect(pageBeside(pageOf(0, 4), 1, week)).toBeNull();
    expect(pageBeside(pageOf(0, 1), -1, week)).toBeNull();
  });

  it('keeps the weekday in another week if that has it', () => {
    expect(pageInWeek(1, 3, schoolDaysOf)).toBe(pageOf(1, 3));
    expect(pageInWeek(0, 6, schoolDaysOf)).toBe(pageOf(0, 5));
    expect(pageInWeek(0, 1, () => [2, 3])).toBe(pageOf(0, 2));
  });

  it('reads the day a date names', () => {
    expect(dayOfDate(firstMonday, '2026-10-21')).toEqual({ week: 1, day: 3 });
    expect(dayOfDate(firstMonday, '2026-10-11')).toEqual({ week: -1, day: 7 });
    expect(dayOfDate(firstMonday, '2026-02-30')).toBeNull();
    expect(dayOfDate(firstMonday, 'soon')).toBeNull();
  });
});
