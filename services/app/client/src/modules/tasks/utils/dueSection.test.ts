import { describe, expect, it } from 'vitest';
import {
  dueSectionOf,
  dueSectionOfDay,
  formatSectionMonth,
} from './dueSection';

const MONDAY = 1;
const SUNDAY = 0;
// The fixtures below are local dates, so the group shares the device's zone.
const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
// Wednesday, 7 October 2026, in the afternoon.
const now = new Date(2026, 9, 7, 15, 30);
const day = (date: number, month = 9, year = 2026) =>
  new Date(year, month, date, 8);

describe('dueSectionOf', () => {
  it('names today and tomorrow regardless of the time of day', () => {
    expect(
      dueSectionOf(new Date(2026, 9, 7, 0, 5), now, MONDAY, localZone).kind,
    ).toBe('today');
    expect(
      dueSectionOf(new Date(2026, 9, 8, 23, 55), now, MONDAY, localZone).kind,
    ).toBe('tomorrow');
  });

  it('names yesterday and the week covering the day before yesterday', () => {
    expect(dueSectionOf(day(6), now, MONDAY, localZone).kind).toBe('yesterday');
    // Wednesday: the day before yesterday, Monday, is still in this week.
    expect(dueSectionOf(day(5), now, MONDAY, localZone).kind).toBe('last_week');
    expect(dueSectionOf(day(4), now, MONDAY, localZone)).toMatchObject({
      kind: 'month',
    });
    // Monday: the day before yesterday, Saturday, is in the previous week.
    const monday = new Date(2026, 9, 12, 9);
    expect(dueSectionOf(day(10), monday, MONDAY, localZone).kind).toBe(
      'last_week',
    );
    expect(dueSectionOf(day(5), monday, MONDAY, localZone).kind).toBe(
      'last_week',
    );
    expect(dueSectionOf(day(4), monday, MONDAY, localZone).kind).toBe('month');
  });

  it('splits the rest of this week from the next by the week start', () => {
    expect(dueSectionOf(day(11), now, MONDAY, localZone).kind).toBe(
      'this_week',
    );
    expect(dueSectionOf(day(12), now, MONDAY, localZone).kind).toBe(
      'next_week',
    );
    expect(dueSectionOf(day(18), now, MONDAY, localZone).kind).toBe(
      'next_week',
    );
    expect(dueSectionOf(day(11), now, SUNDAY, localZone).kind).toBe(
      'next_week',
    );
    expect(dueSectionOf(day(17), now, SUNDAY, localZone).kind).toBe(
      'next_week',
    );
  });

  it('names the rest of this month apart from its past days', () => {
    expect(dueSectionOf(day(19), now, MONDAY, localZone).kind).toBe(
      'later_this_month',
    );
    expect(dueSectionOf(day(31), now, MONDAY, localZone).kind).toBe(
      'later_this_month',
    );
  });

  it('files later and past tasks under their month', () => {
    expect(dueSectionOf(day(3, 10), now, MONDAY, localZone)).toEqual({
      kind: 'month',
      year: 2026,
      month: 10,
    });
    expect(dueSectionOf(day(3), now, MONDAY, localZone)).toEqual({
      kind: 'month',
      year: 2026,
      month: 9,
    });
  });
});

describe('dueSectionOf in the group’s time zone', () => {
  const berlin = 'Europe/Berlin';
  // Berlin: Sunday, 11 October 2026, 23:30 (UTC+2).
  const sundayNight = new Date('2026-10-11T21:30:00Z');

  it('counts days by the group’s midnight, not the device’s', () => {
    // Berlin: Monday, 12 October, 00:30.
    const dueAfterMidnight = new Date('2026-10-11T22:30:00Z');
    expect(
      dueSectionOf(dueAfterMidnight, sundayNight, MONDAY, berlin).kind,
    ).toBe('tomorrow');
    expect(
      dueSectionOf(
        new Date('2026-10-11T21:45:00Z'),
        sundayNight,
        MONDAY,
        berlin,
      ).kind,
    ).toBe('today');
  });

  it('starts the week on the group’s calendar day', () => {
    // Berlin: Tuesday, 13 October, 00:30, though UTC still says Monday.
    expect(
      dueSectionOf(
        new Date('2026-10-12T22:30:00Z'),
        sundayNight,
        MONDAY,
        berlin,
      ).kind,
    ).toBe('next_week');
  });

  it('compares calendar day strings against the group’s current day', () => {
    expect(
      dueSectionOfDay('2026-10-11', sundayNight, MONDAY, berlin).kind,
    ).toBe('today');
    expect(
      dueSectionOfDay('2026-10-10', sundayNight, MONDAY, berlin).kind,
    ).toBe('yesterday');
    expect(
      dueSectionOfDay('2026-10-05', sundayNight, MONDAY, berlin).kind,
    ).toBe('last_week');
    expect(dueSectionOfDay('2026-10-04', sundayNight, MONDAY, berlin)).toEqual({
      kind: 'month',
      year: 2026,
      month: 9,
    });
  });
});

describe('formatSectionMonth', () => {
  it('adds the year only outside the current one', () => {
    expect(
      formatSectionMonth(
        { kind: 'month', year: 2026, month: 10 },
        'en',
        now,
        localZone,
      ),
    ).toBe('November');
    expect(
      formatSectionMonth(
        { kind: 'month', year: 2027, month: 0 },
        'en',
        now,
        localZone,
      ),
    ).toBe('January 2027');
  });
});
