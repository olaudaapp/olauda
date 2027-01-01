import type { GroupSummaryDto } from '@/api/schema';
import type {
  AbWeek,
  Lesson,
  MemberSchedule,
  Schedule,
  ScheduleConfig,
  Timetable,
} from '@/modules/schedule/types';
import { abWeekOf } from './abWeeks';
import { scheduleConfigOrDefault } from './slotTimes';
import { addDays, isoDate, parseIsoDate } from '@/common/utils/isoDate';
import { DEFAULT_SCHOOL_DAYS, mondayOf, WEEKDAYS, weekdayOf } from './weekday';

/*
 * A group's timetables follow each other, each in effect until the next one
 * starts. So what a day is like, its lessons and times, is only known with
 * its date: every function here takes one as YYYY-MM-DD.
 */

type Timetables = Pick<Schedule, 'timetables'>;

/** The schedule as far as the group tells it before it loads: today's times. */
export const scheduleOfGroup = (
  group: Pick<GroupSummaryDto, 'scheduleConfig' | 'schoolDays'> | null,
): MemberSchedule => ({
  timetables: [
    {
      id: '',
      startsOn: null,
      config: scheduleConfigOrDefault(group?.scheduleConfig),
      schoolDays: [...(group?.schoolDays ?? DEFAULT_SCHOOL_DAYS)],
      hasAbWeeks: false,
      createdOn: '',
    },
  ],
  lessons: [],
  abWeeks: null,
  shortDays: [],
  pastCourses: [],
  hiddenByCourses: 0,
  revision: 0,
});

export function timetableOn({ timetables }: Timetables, date: string) {
  return (
    timetables.findLast(({ startsOn }) => !startsOn || startsOn <= date) ??
    timetables[0]!
  );
}

/** The last day a timetable is in effect; null while no other follows it. */
export function lastDayOf(
  { timetables }: Timetables,
  id: string,
): string | null {
  const index = timetables.findIndex((timetable) => timetable.id === id);
  const next = timetables[index + 1]?.startsOn;
  return next ? isoDate(addDays(parseIsoDate(next), -1)) : null;
}

/** The timetables in effect on any day from one date to another. */
export const timetablesBetween = (
  schedule: Timetables,
  startDate: string,
  endDate: string,
): Timetable[] =>
  schedule.timetables.filter(({ id, startsOn }) => {
    const lastDay = lastDayOf(schedule, id);
    return (
      (!startsOn || startsOn <= endDate) && (!lastDay || lastDay >= startDate)
    );
  });

/** The lessons one of a whole group's timetables has. */
export function lessonsUnder(
  schedule: Pick<Schedule, 'timetables' | 'lessons'>,
  { id, startsOn }: Pick<Timetable, 'id' | 'startsOn'>,
): Lesson[] {
  const day = startsOn ?? lastDayOf(schedule, id);
  return schedule.lessons.filter((lesson) => !day || isInEffect(lesson, day));
}

/** Whether the timetable of a date has the lesson like this. */
export const isInEffect = (
  { validFrom, validUntil }: Pick<Lesson, 'validFrom' | 'validUntil'>,
  date: string,
): boolean =>
  (!validFrom || validFrom <= date) && (!validUntil || date <= validUntil);

export const isShortDay = (
  schedule: Pick<Schedule, 'timetables' | 'shortDays'>,
  date: string,
): boolean =>
  !!timetableOn(schedule, date).config.shortDay &&
  schedule.shortDays.some(
    ({ startDate, endDate }) => startDate <= date && date <= endDate,
  );

/** When the periods of a date start and end, on a short day its shorter times. */
export function timesOn(
  schedule: Pick<Schedule, 'timetables' | 'shortDays'>,
  date: string,
): ScheduleConfig {
  const { config } = timetableOn(schedule, date);
  return config.shortDay && isShortDay(schedule, date)
    ? { ...config, ...config.shortDay, dayBreaks: {}, shortDay: null }
    : config;
}

/** Whether a date is in an A or a B week; null under a timetable without them. */
export const abWeekOn = (
  schedule: Pick<Schedule, 'timetables' | 'abWeeks'>,
  date: string,
): AbWeek | null =>
  timetableOn(schedule, date).hasAbWeeks
    ? abWeekOf(schedule.abWeeks, isoDate(mondayOf(parseIsoDate(date))))
    : null;

/** The dates of the week starting on `monday`, by their weekday. */
export const datesOfWeek = (monday: string): ReadonlyMap<number, string> =>
  new Map(
    WEEKDAYS.map((day) => [
      day,
      isoDate(addDays(parseIsoDate(monday), day - 1)),
    ]),
  );

/** Whether there is school on a date's weekday, holidays aside. */
export const hasSchoolOn = (schedule: Timetables, date: string): boolean =>
  timetableOn(schedule, date).schoolDays.includes(
    weekdayOf(parseIsoDate(date)),
  );

/** The weekdays with school in the week starting on `monday`, in order. */
export const schoolDaysOfWeek = (
  schedule: Timetables,
  monday: string,
): number[] =>
  [...datesOfWeek(monday)]
    .filter(([, date]) => hasSchoolOn(schedule, date))
    .map(([day]) => day);

/** Every weekday that had school once or will have it. */
export const everySchoolDay = ({ timetables }: Timetables): number[] =>
  WEEKDAYS.filter((day) =>
    timetables.some(({ schoolDays }) => schoolDays.includes(day)),
  );

/**
 * Whether the week starting on `monday` is an A or a B week on any of its
 * days, as a timetable with or without them can start within it.
 */
export function abWeekOfWeek(
  schedule: Pick<Schedule, 'timetables' | 'abWeeks'>,
  monday: string,
): AbWeek | null {
  for (const date of datesOfWeek(monday).values()) {
    const week = abWeekOn(schedule, date);
    if (week) return week;
  }
  return null;
}
