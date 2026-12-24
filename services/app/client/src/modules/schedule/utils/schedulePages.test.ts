import { describe, expect, it } from 'vitest';
import {
  dateOfPage,
  dayOfPage,
  pageOf,
  pageOfDate,
  schoolDayOfDate,
  weekOfPage,
  weekStartOf,
} from './schedulePages';
import { DEFAULT_SCHOOL_DAYS, isoDate } from './weekday';

const firstMonday = new Date(2026, 9, 12);
const weekdays = DEFAULT_SCHOOL_DAYS;

describe('schedule pages', () => {
  it('counts weeks from the first Monday, also backwards', () => {
    expect(isoDate(weekStartOf(firstMonday, 1))).toBe('2026-10-19');
    expect(isoDate(weekStartOf(firstMonday, -1))).toBe('2026-10-05');
  });

  it('gives each week one page per school day', () => {
    expect(pageOf(1, 2, weekdays)).toBe(7);
    expect(weekOfPage(7, weekdays)).toBe(1);
    expect(weekOfPage(-1, weekdays)).toBe(-1);
    expect(isoDate(dateOfPage(firstMonday, 7, weekdays))).toBe('2026-10-21');
    expect(isoDate(dateOfPage(firstMonday, -1, weekdays))).toBe('2026-10-09');
  });

  it('shows a weekend on the Monday after it', () => {
    expect(pageOfDate(firstMonday, new Date(2026, 9, 16, 15), weekdays)).toBe(
      4,
    );
    expect(pageOfDate(firstMonday, new Date(2026, 9, 17), weekdays)).toBe(5);
    expect(pageOfDate(firstMonday, new Date(2026, 9, 18), weekdays)).toBe(5);
  });

  it('reads the school day a date names', () => {
    expect(schoolDayOfDate(firstMonday, '2026-10-21', weekdays)).toEqual({
      week: 1,
      day: 3,
    });
    expect(schoolDayOfDate(firstMonday, '2026-10-17', weekdays)).toBeNull();
    expect(schoolDayOfDate(firstMonday, '2026-02-30', weekdays)).toBeNull();
    expect(schoolDayOfDate(firstMonday, 'soon', weekdays)).toBeNull();
  });

  it('pages through whichever weekdays have school', () => {
    // No school on Wednesdays, but on Saturdays.
    const days = [1, 2, 4, 5, 6];
    expect(dayOfPage(7, days)).toBe(4);
    expect(dayOfPage(-1, days)).toBe(6);
    expect(isoDate(dateOfPage(firstMonday, 7, days))).toBe('2026-10-22');
    expect(isoDate(dateOfPage(firstMonday, -1, days))).toBe('2026-10-10');

    // A Wednesday shows the Thursday after it, a Sunday the Monday.
    expect(pageOfDate(firstMonday, new Date(2026, 9, 14), days)).toBe(2);
    expect(pageOfDate(firstMonday, new Date(2026, 9, 17), days)).toBe(4);
    expect(pageOfDate(firstMonday, new Date(2026, 9, 18), days)).toBe(5);

    expect(schoolDayOfDate(firstMonday, '2026-10-17', days)).toEqual({
      week: 0,
      day: 6,
    });
    expect(schoolDayOfDate(firstMonday, '2026-10-14', days)).toBeNull();
  });
});
