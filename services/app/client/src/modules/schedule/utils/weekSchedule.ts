import type {
  Holiday,
  Lesson,
  LessonGroup,
  Schedule,
  ScheduleConfig,
  ScheduleLayout,
  Substitution,
} from '@/modules/schedule/types';
import {
  daySlots,
  freeTimeAfter,
  isAttended,
  type DayCells,
} from './cancelledLessons';
import type { ScheduleDeadline } from './deadlines';
import {
  buildScheduleLayout,
  freeSlotRuns,
  slotsBeforeTakenInBreaks,
  slotsJoinedToNext,
} from './layout';
import {
  groupOverlappingLessons,
  lessonGroupsByDay,
  lessonLastSlot,
  lessonsSlotRange,
  type SlotRange,
} from './lesson';
import { slotRangeMinutes } from './slotTimes';
import { lessonsOfWeek } from './substitutions';

/** What a week of the schedule is made of. */
export interface WeekFacts {
  /** The regular schedule as the member sees it. */
  schedule: Schedule;
  /** YYYY-MM-DD */
  monday: string;
  changes: readonly Substitution[];
  schoolDays: readonly number[];
  holidays: ReadonlyMap<number, Holiday>;
  timesOf: (day: number) => ScheduleConfig;
  /** What is due on a day once its last lesson is over. */
  deadlinesAfter: (
    day: number,
    schoolEndMinutes: number | null,
  ) => readonly ScheduleDeadline[];
  isPersonalized: boolean;
  hasCourseSelection: boolean;
  isLoading: boolean;
}

/** The last slot of each day that one of the lessons fills. */
function lastSlotByDay(lessons: readonly Lesson[]): Map<number, number> {
  const byDay = new Map<number, number>();
  for (const lesson of lessons) {
    const last = Math.max(byDay.get(lesson.day) ?? 0, lessonLastSlot(lesson));
    byDay.set(lesson.day, last);
  }
  return byDay;
}

/** A week as it takes place, with what the schedule shows between its lessons. */
export function weekScheduleOf({
  schedule,
  monday,
  changes,
  schoolDays,
  holidays,
  timesOf,
  deadlinesAfter,
  isPersonalized,
  hasCourseSelection,
  isLoading,
}: WeekFacts) {
  const byDay = <T>(valueOf: (day: number) => T): ReadonlyMap<number, T> =>
    new Map(schoolDays.map((day) => [day, valueOf(day)]));

  // A holiday leaves its day as if the timetable had no lessons on it, and
  // a change can have moved a lesson to a day that has no school anymore.
  const effectiveLessons = lessonsOfWeek(schedule, monday, changes).filter(
    ({ day }) => schoolDays.includes(day) && !holidays.has(day),
  );
  const groupedLessons = groupOverlappingLessons(effectiveLessons);
  const groupsByDay = lessonGroupsByDay(groupedLessons);
  const groupsOf = (day: number): readonly LessonGroup[] =>
    groupsByDay.get(day) ?? [];
  const slotsByDay = new Map<number, DayCells>(
    [...groupsByDay].map(([day, groups]) => [day, daySlots(groups)]),
  );

  const lastShownSlotByDay = lastSlotByDay(effectiveLessons);
  /** The last slot of each day the member actually has to attend. */
  const lastAttendedSlotByDay = lastSlotByDay(
    effectiveLessons.filter(isAttended),
  );

  const freeTimeByLesson = new Map(
    effectiveLessons.map((lesson) => [
      lesson.id,
      freeTimeAfter(
        lesson,
        effectiveLessons.filter(({ day }) => day === lesson.day),
        timesOf(lesson.day),
        hasCourseSelection,
      ),
    ]),
  );

  const freeRunsByDay = byDay((day) => {
    const lastAttendedSlot = lastAttendedSlotByDay.get(day);
    if (!isPersonalized || lastAttendedSlot === undefined) return [];
    // Before the first lesson, the cancelled ones already tell how long the
    // member is free.
    const firstSlot = slotsByDay.get(day)?.firstSlot ?? 1;
    return freeSlotRuns(groupsOf(day), lastAttendedSlot, {}).filter(
      (run) => run.firstSlot >= firstSlot,
    );
  });
  const freeRunsOfDay = (day: number) => freeRunsByDay.get(day) ?? [];

  const lessonCellsOf = (day: number): SlotRange[] =>
    groupsOf(day).map(({ lessons }) => lessonsSlotRange(lessons));

  /*
   * Free time takes in the breaks around it, so it runs to the start of the
   * next lesson. The break right before keeps its row, whose time is where
   * the free time starts. A lesson takes in the breaks between its slots:
   * its teacher decides when to have them, so the day does not claim to know.
   */
  const takenInBreaksByDay = byDay((day) =>
    slotsBeforeTakenInBreaks(lessonCellsOf(day), freeRunsOfDay(day)),
  );

  const dayEndMinutesByDay = byDay((day) => {
    const lastSlot = lastAttendedSlotByDay.get(day);
    return lastSlot === undefined
      ? null
      : slotRangeMinutes(timesOf(day), day, lastSlot).end;
  });
  const deadlinesByDay = byDay((day) =>
    holidays.has(day)
      ? []
      : deadlinesAfter(day, dayEndMinutesByDay.get(day) ?? null),
  );
  const deadlineMinutesByDay = byDay((day) =>
    (deadlinesByDay.get(day) ?? []).map(({ minutes }) => minutes),
  );

  /*
   * A day shows no breaks past the last lesson the member attends, so rows
   * no day of the layout shows a break in are left out instead of staying
   * empty. While loading, every break holds its place for the skeletons.
   */
  const layoutOf = (
    days: readonly number[],
    { firstSlot, lastSlot, cancelledCells }: Partial<DayCells> = {},
  ): ScheduleLayout =>
    isLoading
      ? buildScheduleLayout(timesOf, days, {
          breaksBeforeSlot: () => Infinity,
          dayEndSlots: new Set(),
          joinedSlots: new Set(),
        })
      : buildScheduleLayout(timesOf, days, {
          breaksBeforeSlot: (day) => lastAttendedSlotByDay.get(day) ?? 0,
          takenInBreaks: (day) => takenInBreaksByDay.get(day) ?? new Set(),
          dayEndSlots: new Set(
            days.flatMap((day) => lastAttendedSlotByDay.get(day) ?? []),
          ),
          joinedSlots: slotsJoinedToNext(
            days.flatMap((day) => [
              ...lessonCellsOf(day),
              ...freeRunsOfDay(day),
            ]),
          ),
          minSlot: firstSlot,
          maxSlot: lastSlot,
          cancelledCells,
          deadlinesByDay: deadlineMinutesByDay,
        });

  return {
    effectiveLessons,
    groupedLessons,
    /** The last slot of each day that shows a lesson at all. */
    lastShownSlotByDay,
    lastAttendedSlotByDay,
    dayEndMinutesByDay,
    deadlinesByDay,
    /** Filtered, the slots without a lesson before the day's last one. */
    freeRunsOfDay,
    /** The whole week side by side, sharing its rows. */
    weekLayout: layoutOf(schoolDays),
    /** Each day on its own, as a phone shows it. */
    dayLayouts: byDay((day) => layoutOf([day], slotsByDay.get(day))),
    /** The time a cancelled lesson leaves free, if it leaves any. */
    freeTimeAfterLesson: (lesson: Lesson) =>
      freeTimeByLesson.get(lesson.id) ?? null,
  };
}
