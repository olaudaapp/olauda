import type {
  Lesson,
  LessonGroup,
  ScheduleBreaks,
  ScheduleConfig,
  ScheduleLayout,
  ScheduleRow,
} from '@/modules/schedule/types';
import { lessonsSlotRange, type SlotRange } from './lesson';
import { breaksOn } from './breaks';
import {
  formatMinuteRange,
  slotRangeMinutes,
  type MinuteRange,
} from './slotTimes';
import { formatTimeOfDay } from '@/common/utils/timeOfDay';
import { clamp } from '@/common/utils/clamp';

/** The day headers take the first row. */
const FIRST_SLOT_ROW = 2;
const MIN_CELL_HEIGHT_PX = 62;
/** Each lesson a cell stacks needs this much, so parallel courses stay legible. */
const STACKED_LESSON_HEIGHT_PX = 58;
/** A lesson that shows nothing but its name and that it is cancelled. */
const CANCELLED_LESSON_HEIGHT_PX = 40;
/** Extra vertical track between adjacent separators (day end and deadlines). */
const SEPARATOR_GAP_ROW = '0.75rem';

export type LessonRow = Extract<ScheduleRow, { kind: 'lesson' }>;

export const lessonRowsOf = (layout: Pick<ScheduleLayout, 'rows'>) =>
  layout.rows.filter((row): row is LessonRow => row.kind === 'lesson');

export interface ScheduleLayoutOptions {
  /**
   * Gives each break of a day before this slot a row of its own; later
   * breaks, and all breaks by default, let lessons follow each other directly.
   */
  breaksBeforeSlot?: (day: number) => number;
  /** Slots of a day whose break lies inside a lesson or free time, which takes it in. */
  takenInBreaks?: (day: number) => ReadonlySet<number>;
  /** Slots a day ends after, each followed by a row that shows when it ends. */
  dayEndSlots?: ReadonlySet<number>;
  /** Slots that run into the next one without a gap, as a cell spanning both does. */
  joinedSlots?: ReadonlySet<number>;
  /** First slot to lay out rows for; the day's first by default. */
  minSlot?: number;
  /**
   * Last slot to lay out rows for; the longest day's last by default. A phone
   * day stops at its last shown lesson so deadlines below day end follow
   * directly without empty slot rows in between.
   */
  maxSlot?: number;
  /**
   * Cells before `minSlot` or past `maxSlot` whose lessons are all cancelled.
   * Each gets one row instead of its slots' rows, which would read as time to
   * attend.
   */
  cancelledCells?: readonly SlotRange[];
  /**
   * Minutes since midnight of after-end-of-day deadlines per day. Each
   * distinct `(minutes, occurrence)` gets a row below the lessons, spaced
   * further apart from any separator directly above it.
   */
  deadlinesByDay?: ReadonlyMap<number, readonly number[]>;
}

/** Slots whose boundary to the next slot lies inside a cell and on no cell's edge. */
export function slotsJoinedToNext(cells: readonly SlotRange[]): Set<number> {
  const spanned = new Set<number>();
  const edges = new Set<number>();
  for (const { firstSlot, lastSlot } of cells) {
    edges.add(firstSlot - 1);
    edges.add(lastSlot);
    for (let slot = firstSlot; slot < lastSlot; slot++) spanned.add(slot);
  }
  return spanned.difference(edges);
}

/**
 * Slots followed by a break that a lesson or free time takes in: those between
 * a cell's slots, and the one right after free time, which lasts until the
 * next lesson.
 */
export function slotsBeforeTakenInBreaks(
  lessonCells: readonly SlotRange[],
  freeRuns: readonly SlotRange[],
): Set<number> {
  const slots = new Set<number>();
  const add = (firstSlot: number, lastSlot: number) => {
    for (let slot = firstSlot; slot <= lastSlot; slot++) slots.add(slot);
  };
  for (const cell of lessonCells) add(cell.firstSlot, cell.lastSlot - 1);
  for (const run of freeRuns) add(run.firstSlot, run.lastSlot);
  return slots;
}

/**
 * Runs of slots up to `lastSlot` that no cell fills, earliest first. A break
 * in `splitAtBreaks` ends a run at the slot it follows.
 */
export function freeSlotRuns(
  groups: readonly LessonGroup[],
  lastSlot: number,
  splitAtBreaks: ScheduleBreaks = {},
): SlotRange[] {
  const filled = new Set<number>();
  for (const { lessons } of groups) {
    const range = lessonsSlotRange(lessons);
    for (let slot = range.firstSlot; slot <= range.lastSlot; slot++) {
      filled.add(slot);
    }
  }
  const runs: SlotRange[] = [];
  for (let slot = 1; slot <= lastSlot; slot++) {
    if (filled.has(slot)) continue;
    const run = runs.at(-1);
    const breakBefore = (splitAtBreaks[slot - 1] ?? 0) > 0;
    if (run?.lastSlot === slot - 1 && !breakBefore) run.lastSlot = slot;
    else runs.push({ firstSlot: slot, lastSlot: slot });
  }
  return runs;
}

/** The value most of `values` share; of equally common ones, the first. */
function mostCommon(values: readonly number[]): number {
  const counts = new Map<number, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  let best = values[0] ?? 0;
  for (const [value, count] of counts) {
    if (count > (counts.get(best) ?? 0)) best = value;
  }
  return best;
}

/*
 * Lesson rows, interleaved with breaks where shown. Days side by side share
 * their rows, so a break any of them shows gets a row, which the others leave
 * empty. A row names the time most of its days share. A day that ends where
 * no break follows gets a row of its own, so its end shows a time like a
 * break does. Start times count every break, shown or not. Each day has times
 * of its own, as one of them can be short or the first of a new timetable.
 */
export function buildScheduleLayout(
  timesOf: (day: number) => ScheduleConfig,
  days: readonly number[],
  {
    breaksBeforeSlot = () => 0,
    takenInBreaks = () => new Set(),
    dayEndSlots = new Set(),
    joinedSlots = new Set(),
    minSlot = 1,
    maxSlot = Infinity,
    cancelledCells = [],
    deadlinesByDay,
  }: ScheduleLayoutOptions = {},
): ScheduleLayout {
  const rows: ScheduleRow[] = [];
  const rowSizes: string[] = [];
  const lessonGridRows = new Map<number, number>();
  const cancelledSlots = new Set<number>();
  /** The times most days start and end each slot at; its row names the start. */
  const sharedStarts = new Map<number, number>();
  const sharedEnds = new Map<number, number>();
  const totalSlots = Math.max(...days.map((day) => timesOf(day).totalSlots));
  const lastSlot = clamp(maxSlot, 0, totalSlots);
  let gridRow = FIRST_SLOT_ROW;

  /** When the days that have the slot start and end it. */
  const rangesOf = (slot: number) =>
    days
      .filter((day) => slot <= timesOf(day).totalSlots)
      .map((day) => ({ day, ...slotRangeMinutes(timesOf(day), day, slot) }));
  const shareTimes = (slot: number, ranges: readonly MinuteRange[]) => {
    const start = mostCommon(ranges.map((range) => range.start));
    sharedStarts.set(slot, start);
    sharedEnds.set(slot, mostCommon(ranges.map((range) => range.end)));
    return start;
  };

  const addCancelledCells = (cells: readonly SlotRange[]) => {
    for (const cell of cells) {
      for (let slot = cell.firstSlot; slot <= cell.lastSlot; slot++) {
        lessonGridRows.set(slot, gridRow);
        shareTimes(slot, rangesOf(slot));
        cancelledSlots.add(slot);
      }
      rows.push({
        kind: 'cancelled',
        gridRow: gridRow++,
        ...cell,
        startTime: formatTimeOfDay(sharedStarts.get(cell.firstSlot) ?? 0),
      });
      rowSizes.push('auto');
    }
  };

  addCancelledCells(cancelledCells.filter((cell) => cell.lastSlot < minSlot));
  for (let slot = minSlot; slot <= lastSlot; slot++) {
    const ranges = rangesOf(slot);
    const start = shareTimes(slot, ranges);
    lessonGridRows.set(slot, gridRow);
    rows.push({
      kind: 'lesson',
      gridRow: gridRow++,
      slot,
      startTime: formatTimeOfDay(start),
      joinsPrevious:
        joinedSlots.has(slot - 1) && rows.at(-1)?.kind === 'lesson',
    });
    rowSizes.push('auto');

    const durationMinsByDay = new Map(
      days.flatMap((day) => {
        const times = timesOf(day);
        const durationMins = breaksOn(times, day)[slot] ?? 0;
        const shown =
          durationMins > 0 &&
          slot < Math.min(breaksBeforeSlot(day), times.totalSlots) &&
          !takenInBreaks(day).has(slot);
        return shown ? [[day, durationMins] as const] : [];
      }),
    );
    if (durationMinsByDay.size > 0) {
      const breakStarts = ranges
        .filter(({ day }) => durationMinsByDay.has(day))
        .map(({ end }) => end);
      rows.push({
        kind: 'break',
        gridRow: gridRow++,
        afterSlot: slot,
        startTime: formatTimeOfDay(mostCommon(breakStarts)),
        durationMinsByDay,
      });
      rowSizes.push('auto');
    } else if (dayEndSlots.has(slot)) {
      rows.push({
        kind: 'dayEnd',
        gridRow: gridRow++,
        afterSlot: slot,
        startTime: formatTimeOfDay(mostCommon(ranges.map(({ end }) => end))),
      });
      rowSizes.push('auto');
    }
  }

  addCancelledCells(cancelledCells.filter((cell) => cell.lastSlot >= minSlot));

  if (deadlinesByDay && deadlinesByDay.size > 0) {
    const maxCountByMinute = new Map<number, number>();
    for (const day of days) {
      const counts = new Map<number, number>();
      for (const minutes of deadlinesByDay.get(day) ?? []) {
        const next = (counts.get(minutes) ?? 0) + 1;
        counts.set(minutes, next);
        maxCountByMinute.set(
          minutes,
          Math.max(maxCountByMinute.get(minutes) ?? 0, next),
        );
      }
    }
    const sortedMinutes = [...maxCountByMinute.keys()].sort((a, b) => a - b);
    for (const minutes of sortedMinutes) {
      const count = maxCountByMinute.get(minutes) ?? 0;
      for (let occurrence = 0; occurrence < count; occurrence++) {
        const previous = rows.at(-1);
        if (
          previous &&
          previous.kind !== 'lesson' &&
          previous.kind !== 'cancelled'
        ) {
          rowSizes.push(SEPARATOR_GAP_ROW);
          gridRow++;
        }
        rows.push({
          kind: 'deadline',
          gridRow: gridRow++,
          minutes,
          occurrence,
          startTime: formatTimeOfDay(minutes),
        });
        rowSizes.push('auto');
      }
    }
  }

  const gridRowOfSlot = (slot: number): number =>
    lessonGridRows.get(slot) ??
    slot + FIRST_SLOT_ROW - 1 + (rows.length - totalSlots);

  /*
   * Skeletons find their slot's row through the slot variables, not a fixed
   * row number: a later layout can insert rows, and a skeleton still fading
   * out would otherwise sit on the row that took its place and stretch it
   * until removed.
   */
  const gridStyle = {
    gridTemplateRows: ['auto', ...rowSizes].join(' '),
    ...Object.fromEntries(
      [...lessonGridRows].map(([slot, row]) => [
        `--slot-${slot}-row`,
        String(row),
      ]),
    ),
  };

  const groupStyle = (group: readonly Lesson[], gridColumn: number) => {
    const { firstSlot, lastSlot } = lessonsSlotRange(group);
    const minHeight = cancelledSlots.has(firstSlot)
      ? group.length * CANCELLED_LESSON_HEIGHT_PX
      : Math.max(MIN_CELL_HEIGHT_PX, group.length * STACKED_LESSON_HEIGHT_PX);
    return {
      gridColumn: String(gridColumn),
      gridRow: `${gridRowOfSlot(firstSlot)} / ${gridRowOfSlot(lastSlot) + 1}`,
      minHeight: `${minHeight}px`,
    };
  };

  const differingTimeOf = (group: readonly Lesson[]) => {
    const day = group[0]?.day;
    if (day === undefined) return null;
    const { firstSlot, lastSlot } = lessonsSlotRange(group);
    const time = slotRangeMinutes(timesOf(day), day, firstSlot, lastSlot);
    return time.start === sharedStarts.get(firstSlot) &&
      time.end === sharedEnds.get(lastSlot)
      ? null
      : formatMinuteRange(time);
  };

  return { rows, gridRowOfSlot, gridStyle, groupStyle, differingTimeOf };
}
