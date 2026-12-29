import { describe, expect, it } from 'vitest';
import type { Holiday } from '@/modules/schedule/types';
import {
  isDayOver,
  isRecapDay,
  lastRecapDay,
  recapDaysOf,
  toggleRecapDay,
  type RecapCalendar,
} from './recapDays';

const christmas = {
  kind: 'school',
  startDate: '2026-12-23',
  endDate: '2027-01-02',
} as Holiday;

// A Tuesday.
const calendar = (overrides: Partial<RecapCalendar> = {}): RecapCalendar => ({
  hasSchoolOn: (date) => ![0, 6].includes(new Date(`${date}T12:00`).getDay()),
  holidays: [],
  now: new Date(2026, 11, 22, 11, 0),
  isTodayOver: false,
  ...overrides,
});

describe('isDayOver', () => {
  it('waits for the last lesson to end', () => {
    expect(isDayOver(12 * 60, 13 * 60)).toBe(false);
    expect(isDayOver(13 * 60, 13 * 60)).toBe(true);
  });

  it('waits for the evening where no lesson tells', () => {
    expect(isDayOver(17 * 60, null)).toBe(false);
    expect(isDayOver(18 * 60, null)).toBe(true);
  });
});

describe('isRecapDay', () => {
  it('has the school days before today', () => {
    expect(isRecapDay('2026-12-21', calendar())).toBe(true);
    expect(isRecapDay('2026-12-19', calendar())).toBe(false);
    expect(isRecapDay('2026-12-23', calendar())).toBe(false);
  });

  it('has today once its lessons are over', () => {
    expect(isRecapDay('2026-12-22', calendar())).toBe(false);
    expect(isRecapDay('2026-12-22', calendar({ isTodayOver: true }))).toBe(
      true,
    );
  });

  it('leaves out days without school', () => {
    const later = calendar({
      holidays: [christmas],
      now: new Date(2027, 0, 5, 11, 0),
    });
    expect(isRecapDay('2026-12-22', later)).toBe(true);
    expect(isRecapDay('2026-12-28', later)).toBe(false);
    expect(isRecapDay('2027-01-04', later)).toBe(true);
  });

  it('ends where tasks and schedule changes have been deleted', () => {
    expect(isRecapDay('2026-09-28', calendar())).toBe(true);
    expect(isRecapDay('2026-09-25', calendar())).toBe(false);
  });
});

describe('lastRecapDay', () => {
  it('is the last day with lessons, across holidays', () => {
    const afterHolidays = calendar({
      holidays: [christmas],
      now: new Date(2027, 0, 4, 7, 0),
    });
    expect(lastRecapDay(afterHolidays, () => true)).toBe('2026-12-22');
    expect(lastRecapDay(afterHolidays, (date) => date !== '2026-12-22')).toBe(
      '2026-12-21',
    );
  });

  it('is the last school day in a group without a timetable', () => {
    expect(lastRecapDay(calendar(), () => false)).toBe('2026-12-21');
  });

  it('is unknown without a school day to look back on', () => {
    const withoutSchool = calendar({ hasSchoolOn: () => false });
    expect(lastRecapDay(withoutSchool, () => true)).toBeNull();
  });
});

describe('recapDaysOf', () => {
  it('reads the days of a link in order, each once', () => {
    expect(recapDaysOf('2026-12-22,2026-12-21,2026-12-22')).toEqual([
      '2026-12-21',
      '2026-12-22',
    ]);
  });

  it('leaves out what is no date', () => {
    expect(recapDaysOf('2026-02-31,yesterday,,2026-12-21')).toEqual([
      '2026-12-21',
    ]);
    expect(recapDaysOf(undefined)).toEqual([]);
    expect(recapDaysOf(['2026-12-21'])).toEqual([]);
  });
});

describe('toggleRecapDay', () => {
  it('adds a day in its place and takes it away again', () => {
    const both = toggleRecapDay(['2026-12-22'], '2026-12-21');
    expect(both).toEqual(['2026-12-21', '2026-12-22']);
    expect(toggleRecapDay(both, '2026-12-22')).toEqual(['2026-12-21']);
  });
});
