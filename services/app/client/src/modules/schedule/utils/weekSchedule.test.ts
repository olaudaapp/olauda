import { describe, expect, it, vi } from 'vitest';
import type {
  Holiday,
  Lesson,
  ScheduleConfig,
  Substitution,
} from '@/modules/schedule/types';
import { scheduleOfGroup } from './timetables';
import { weekScheduleOf, type WeekFacts } from './weekSchedule';

// Slot 1 runs 08:00-08:45, slot 2 08:45-09:30, and so on.
const config: ScheduleConfig = {
  startTime: '08:00',
  totalSlots: 8,
  lessonDurationMins: 45,
  breaks: {},
  dayBreaks: {},
};
const MONDAY = 1;
const TUESDAY = 2;
const FIRST_DAY = '2024-01-01';

const at = (hours: number, minutes: number) => hours * 60 + minutes;

const lesson = (id: string, day: number, slot: number): Lesson => ({
  id,
  day,
  slot,
  duration: 1,
  isDalton: false,
});

const cancelled = (lessonId: string): Substitution => ({
  id: `sub-${lessonId}`,
  lessonId,
  weekStart: FIRST_DAY,
  cancelled: true,
  createdAt: FIRST_DAY,
});

const holidayOnMonday = new Map([[MONDAY, {} as Holiday]]);

const weekOf = (lessons: Lesson[], facts: Partial<WeekFacts> = {}) =>
  weekScheduleOf({
    schedule: { ...scheduleOfGroup(null), lessons },
    monday: FIRST_DAY,
    changes: [],
    schoolDays: [MONDAY, TUESDAY],
    holidays: new Map(),
    timesOf: () => config,
    deadlinesAfter: () => [],
    isPersonalized: true,
    hasCourseSelection: true,
    isLoading: false,
    ...facts,
  });

const idsOf = ({ effectiveLessons }: ReturnType<typeof weekOf>) =>
  effectiveLessons.map(({ id }) => id);

describe('weekScheduleOf', () => {
  it('has no lessons on a holiday and on a day without school', () => {
    const lessons = [
      lesson('mon', MONDAY, 1),
      lesson('tue', TUESDAY, 1),
      lesson('sat', 6, 1),
    ];

    expect(idsOf(weekOf(lessons))).toEqual(['mon', 'tue']);
    expect(idsOf(weekOf(lessons, { holidays: holidayOnMonday }))).toEqual([
      'tue',
    ]);
  });

  it('ends the day with the last lesson that takes place', () => {
    const week = weekOf(
      [lesson('first', MONDAY, 1), lesson('last', MONDAY, 3)],
      { changes: [cancelled('last')] },
    );

    expect(week.lastShownSlotByDay.get(MONDAY)).toBe(3);
    expect(week.lastAttendedSlotByDay.get(MONDAY)).toBe(1);
    expect(week.dayEndMinutesByDay.get(MONDAY)).toBe(at(8, 45));
    expect(week.dayEndMinutesByDay.get(TUESDAY)).toBeNull();
  });

  it('shows free slots only to a member whose courses are known', () => {
    const lessons = [lesson('first', MONDAY, 1), lesson('last', MONDAY, 4)];
    const freeSlots = (isPersonalized: boolean) =>
      weekOf(lessons, { isPersonalized })
        .freeRunsOfDay(MONDAY)
        .map(({ firstSlot, lastSlot }) => [firstSlot, lastSlot]);

    expect(freeSlots(true)).toEqual([[2, 3]]);
    expect(freeSlots(false)).toEqual([]);
  });

  it('asks what is due after the last lesson, but not on a holiday', () => {
    const deadlinesAfter = vi.fn(() => []);
    weekOf([lesson('mon', MONDAY, 2), lesson('tue', TUESDAY, 1)], {
      holidays: holidayOnMonday,
      deadlinesAfter,
    });

    expect(deadlinesAfter.mock.calls).toEqual([[TUESDAY, at(8, 45)]]);
  });
});
