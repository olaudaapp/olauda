import { describe, expect, it } from 'vitest';
import type { Lesson, Schedule, Timetable } from '@/modules/schedule/types';
import { DEFAULT_SCHEDULE_CONFIG } from './slotTimes';
import {
  abWeekOfWeek,
  abWeekOn,
  everySchoolDay,
  hasSchoolOn,
  isShortDay,
  lastDayOf,
  lessonsUnder,
  scheduleOfGroup,
  schoolDaysOfWeek,
  timesOn,
  timetableOn,
  timetablesBetween,
} from './timetables';

const timetable = (
  id: string,
  startsOn: string | null,
  extra: Partial<Timetable> = {},
): Timetable => ({
  id,
  startsOn,
  config: DEFAULT_SCHEDULE_CONFIG,
  schoolDays: [1, 2, 3, 4, 5],
  hasAbWeeks: false,
  createdOn: '2026-08-31',
  ...extra,
});

/** The second from a Thursday on, the third from the new half-year on. */
const schedule: Schedule = {
  ...scheduleOfGroup(null),
  timetables: [
    timetable('first', null),
    timetable('second', '2026-11-05', {
      config: {
        ...DEFAULT_SCHEDULE_CONFIG,
        breaks: { 2: 20 },
        dayBreaks: { 5: { 1: 10 } },
        shortDay: {
          startTime: '08:30',
          lessonDurationMins: 30,
          breaks: { 2: 10 },
        },
      },
    }),
    timetable('third', '2027-02-08', { hasAbWeeks: true }),
  ],
  abWeeks: [{ from: '2027-02-08', week: 'B' }],
};

describe('timetables', () => {
  it('are in effect until the next one starts', () => {
    const on = (date: string) => timetableOn(schedule, date).id;

    expect(on('2020-01-01')).toBe('first');
    expect(on('2026-11-04')).toBe('first');
    expect(on('2026-11-05')).toBe('second');
    expect(on('2027-02-07')).toBe('second');
    expect(on('2030-01-01')).toBe('third');
    expect(lastDayOf(schedule, 'first')).toBe('2026-11-04');
    expect(lastDayOf(schedule, 'third')).toBeNull();
  });

  it('are found by the days they are in effect on', () => {
    const between = (startDate: string, endDate: string) =>
      timetablesBetween(schedule, startDate, endDate).map(({ id }) => id);

    expect(between('2026-11-04', '2026-11-04')).toEqual(['first']);
    expect(between('2026-11-04', '2026-11-05')).toEqual(['first', 'second']);
    expect(between('2027-02-08', '2027-02-12')).toEqual(['third']);
  });

  it('have the lessons that are like that on all of their days', () => {
    const lesson = (id: string, extra: Partial<Lesson> = {}): Lesson => ({
      id,
      day: 1,
      slot: 1,
      duration: 1,
      isDalton: false,
      ...extra,
    });
    const lessons = [
      lesson('always'),
      lesson('moved', { slot: 1, validUntil: '2027-02-07' }),
      lesson('moved', { slot: 4, validFrom: '2027-02-08' }),
      lesson('gone', { validUntil: '2026-11-04' }),
      lesson('new', { validFrom: '2026-11-05' }),
    ];
    const under = (index: number) =>
      lessonsUnder({ ...schedule, lessons }, schedule.timetables[index]!).map(
        ({ id, slot }) => `${id} ${slot}`,
      );

    expect(under(0)).toEqual(['always 1', 'moved 1', 'gone 1']);
    expect(under(1)).toEqual(['always 1', 'moved 1', 'new 1']);
    expect(under(2)).toEqual(['always 1', 'moved 4', 'new 1']);
  });

  it('each have their own school days, which a week can share', () => {
    const [first, second, third] = schedule.timetables;
    const changing = {
      timetables: [
        first!,
        // Starts on a Thursday.
        { ...second!, schoolDays: [1, 2, 3, 4, 6] },
        third!,
      ],
    };
    expect(schoolDaysOfWeek(changing, '2026-10-26')).toEqual([1, 2, 3, 4, 5]);
    expect(schoolDaysOfWeek(changing, '2026-11-02')).toEqual([1, 2, 3, 4, 6]);
    expect(hasSchoolOn(changing, '2026-10-30')).toBe(true);
    expect(hasSchoolOn(changing, '2026-11-06')).toBe(false);
    expect(everySchoolDay(changing)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('decide whether a week is an A or a B week', () => {
    expect(abWeekOn(schedule, '2027-02-05')).toBeNull();
    expect(abWeekOn(schedule, '2027-02-10')).toBe('B');
    expect(abWeekOfWeek(schedule, '2027-02-01')).toBeNull();
    expect(abWeekOfWeek(schedule, '2027-02-15')).toBe('A');
  });
});

describe('short days', () => {
  const withShortDays: Schedule = {
    ...schedule,
    shortDays: [
      { id: 'late autumn', startDate: '2026-11-04', endDate: '2026-11-06' },
      { id: 'spring', startDate: '2027-02-09', endDate: '2027-02-09' },
    ],
  };

  it('have the shorter times and breaks of their timetable, whatever weekday they are', () => {
    // A Friday, whose own breaks do not count.
    expect(timesOn(withShortDays, '2026-11-06')).toMatchObject({
      startTime: '08:30',
      lessonDurationMins: 30,
      totalSlots: DEFAULT_SCHEDULE_CONFIG.totalSlots,
      breaks: { 2: 10 },
      dayBreaks: {},
    });
    expect(timesOn(withShortDays, '2026-11-09')).toBe(
      schedule.timetables[1]!.config,
    );
  });

  it('are like any other under a timetable without such times', () => {
    expect(isShortDay(withShortDays, '2026-11-04')).toBe(false);
    expect(isShortDay(withShortDays, '2026-11-05')).toBe(true);
    expect(isShortDay(withShortDays, '2027-02-09')).toBe(false);
  });
});
