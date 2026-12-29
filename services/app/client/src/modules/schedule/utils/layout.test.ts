import { describe, expect, it } from 'vitest';
import type { LessonGroup, ScheduleConfig } from '@/modules/schedule/types';
import {
  buildScheduleLayout,
  freeSlotRuns,
  lessonRowsOf,
  slotsBeforeTakenInBreaks,
} from './layout';

const group = (slot: number, duration = 1): LessonGroup => ({
  key: `${slot}`,
  day: 1,
  lessons: [{ id: `${slot}`, day: 1, slot, duration, isDalton: false }],
});

describe('free slot runs', () => {
  it('joins free slots next to each other into one run', () => {
    expect(freeSlotRuns([group(1), group(5)], 5)).toEqual([
      { firstSlot: 2, lastSlot: 4 },
    ]);
  });

  it('keeps a single free slot between lessons on its own', () => {
    expect(freeSlotRuns([group(1), group(3), group(6)], 6)).toEqual([
      { firstSlot: 2, lastSlot: 2 },
      { firstSlot: 4, lastSlot: 5 },
    ]);
  });

  it('ends a run at a break it is split at', () => {
    expect(freeSlotRuns([group(1), group(6)], 6, { 2: 0, 3: 15 })).toEqual([
      { firstSlot: 2, lastSlot: 3 },
      { firstSlot: 4, lastSlot: 5 },
    ]);
  });

  it('counts every slot a lesson spans as filled, and none past the last', () => {
    expect(freeSlotRuns([group(2, 2), group(6)], 6)).toEqual([
      { firstSlot: 1, lastSlot: 1 },
      { firstSlot: 4, lastSlot: 5 },
    ]);
  });
});

describe('days with times of their own', () => {
  const usual: ScheduleConfig = {
    startTime: '08:00',
    totalSlots: 3,
    lessonDurationMins: 45,
    breaks: {},
    dayBreaks: {},
  };
  // Short, or the first day of a timetable with another period more.
  const thursday = { ...usual, lessonDurationMins: 30, totalSlots: 4 };
  const layout = buildScheduleLayout(
    (day) => (day === 4 ? thursday : usual),
    [2, 3, 4],
  );
  const lesson = (day: number, slot: number) => [
    { id: `${day}-${slot}`, day, slot, duration: 1, isDalton: false },
  ];

  it('name the time most of them share, and theirs where it differs', () => {
    expect(lessonRowsOf(layout).map(({ startTime }) => startTime)).toEqual([
      '08:00',
      '08:45',
      '09:30',
      '09:30',
    ]);
    expect(layout.differingTimeOf(lesson(3, 2))).toBeNull();
    expect(layout.differingTimeOf(lesson(4, 1))).toBe('08:00 - 08:30');
    expect(layout.differingTimeOf(lesson(4, 2))).toBe('08:30 - 09:00');
  });

  it('take the times of the only one that has the period', () => {
    expect(layout.differingTimeOf(lesson(4, 4))).toBeNull();
  });
});

describe('breaks a cell takes in', () => {
  it('are those between the slots of a lesson, not the one after it', () => {
    expect(
      slotsBeforeTakenInBreaks(
        [
          { firstSlot: 1, lastSlot: 1 },
          { firstSlot: 2, lastSlot: 4 },
        ],
        [],
      ),
    ).toEqual(new Set([2, 3]));
  });

  it('are all until the next lesson for free time', () => {
    expect(
      slotsBeforeTakenInBreaks([], [{ firstSlot: 5, lastSlot: 6 }]),
    ).toEqual(new Set([5, 6]));
  });
});

describe('week layout', () => {
  const config: ScheduleConfig = {
    startTime: '08:00',
    totalSlots: 4,
    lessonDurationMins: 45,
    breaks: { 2: 20 },
    dayBreaks: { 3: { 1: 20 } },
  };
  const layout = buildScheduleLayout(() => config, [1, 2, 3], {
    breaksBeforeSlot: () => Infinity,
  });
  const lesson = (day: number, slot: number) => [
    { id: `${day}-${slot}`, day, slot, duration: 1, isDalton: false },
  ];

  it('gives a break any day has a row, shown on the days that have it', () => {
    const breaks = layout.rows.filter((row) => row.kind === 'break');
    expect(
      breaks.map((row) => [row.afterSlot, [...row.durationMinsByDay]]),
    ).toEqual([
      [1, [[3, 20]]],
      [
        2,
        [
          [1, 20],
          [2, 20],
        ],
      ],
    ]);
  });

  it('leaves out a break that free time takes in', () => {
    const withFreeTime = buildScheduleLayout(() => config, [1, 2], {
      breaksBeforeSlot: () => Infinity,
      takenInBreaks: (day) => new Set(day === 1 ? [2] : []),
    });
    const breaks = withFreeTime.rows.filter((row) => row.kind === 'break');
    expect(breaks.map((row) => [...row.durationMinsByDay])).toEqual([
      [[2, 20]],
    ]);

    const alone = buildScheduleLayout(() => config, [1], {
      breaksBeforeSlot: () => Infinity,
      takenInBreaks: () => new Set([2]),
    });
    expect(alone.rows.some((row) => row.kind === 'break')).toBe(false);
  });

  it('names the times most days share', () => {
    expect(lessonRowsOf(layout).map((row) => row.startTime)).toEqual([
      '08:00',
      '08:45',
      '09:50',
      '10:35',
    ]);
  });

  it('tells the times of a cell on a day that differs', () => {
    expect(layout.differingTimeOf(lesson(1, 2))).toBeNull();
    expect(layout.differingTimeOf(lesson(3, 2))).toBe('09:05 - 09:50');
    expect(layout.differingTimeOf(lesson(3, 3))).toBeNull();
  });

  it('spaces deadline rows further apart from day end and from each other', () => {
    const dayLayout = buildScheduleLayout(() => config, [1], {
      breaksBeforeSlot: () => 2,
      dayEndSlots: new Set([2]),
      maxSlot: 2,
      deadlinesByDay: new Map([[1, [16 * 60, 18 * 60]]]),
    });

    expect(
      dayLayout.rows.map((row) => [row.kind, row.gridRow, row.startTime]),
    ).toEqual([
      ['lesson', 2, '08:00'],
      ['lesson', 3, '08:45'],
      ['dayEnd', 4, '09:30'],
      // Track 5 is the spacer row between dayEnd and the first deadline.
      ['deadline', 6, '16:00'],
      // Track 7 is the spacer row between the two deadlines.
      ['deadline', 8, '18:00'],
    ]);
    expect(dayLayout.gridStyle.gridTemplateRows).toBe(
      'auto auto auto auto 0.75rem auto 0.75rem auto',
    );
  });

  it('shares deadline rows by time across days and stacks same-time deadlines', () => {
    const weekLayout = buildScheduleLayout(() => config, [1, 2], {
      deadlinesByDay: new Map([
        [1, [18 * 60, 18 * 60]],
        [2, [18 * 60, 20 * 60]],
      ]),
    });

    const deadlines = weekLayout.rows.filter((row) => row.kind === 'deadline');
    expect(deadlines.map((row) => [row.startTime, row.occurrence])).toEqual([
      ['18:00', 0],
      ['18:00', 1],
      ['20:00', 0],
    ]);
  });
});

describe('cancelled cells past the last lesson', () => {
  const config: ScheduleConfig = {
    startTime: '08:00',
    totalSlots: 8,
    lessonDurationMins: 45,
    breaks: {},
    dayBreaks: {},
  };
  const layout = buildScheduleLayout(() => config, [1], {
    dayEndSlots: new Set([2]),
    maxSlot: 2,
    cancelledCells: [{ firstSlot: 4, lastSlot: 5 }],
    deadlinesByDay: new Map([[1, [16 * 60]]]),
  });

  it('take one row each, between the end of the day and its deadlines', () => {
    expect(layout.rows.map(({ kind, gridRow }) => [kind, gridRow])).toEqual([
      ['lesson', 2],
      ['lesson', 3],
      ['dayEnd', 4],
      ['cancelled', 5],
      ['deadline', 6],
    ]);
  });

  it('hold their lessons in that row, without the height of a lesson', () => {
    const style = layout.groupStyle(group(4, 2).lessons, 2);
    expect(style.gridRow).toBe('5 / 6');
    expect(style.minHeight).not.toBe(
      layout.groupStyle(group(1).lessons, 2).minHeight,
    );
  });

  it('name no time of their own, which is the usual one', () => {
    expect(layout.differingTimeOf(group(4, 2).lessons)).toBeNull();
  });
});

describe('cancelled cells before the first lesson', () => {
  const layout = buildScheduleLayout(
    () => ({
      startTime: '08:00',
      totalSlots: 8,
      lessonDurationMins: 45,
      breaks: { 2: 20 },
      dayBreaks: {},
    }),
    [1],
    {
      breaksBeforeSlot: () => Infinity,
      minSlot: 3,
      maxSlot: 4,
      cancelledCells: [{ firstSlot: 1, lastSlot: 2 }],
    },
  );

  it('take one row each, with no break before the first lesson', () => {
    expect(
      layout.rows.map(({ kind, gridRow, startTime }) => [
        kind,
        gridRow,
        startTime,
      ]),
    ).toEqual([
      ['cancelled', 2, '08:00'],
      ['lesson', 3, '09:50'],
      ['lesson', 4, '10:35'],
    ]);
    expect(layout.gridRowOfSlot(2)).toBe(2);
  });
});
