import type { Schedule, Timetable } from '@/modules/schedule/types';
import { addDays, isoDate, parseIsoDate } from '@/common/utils/isoDate';
import { DAYS_PER_WEEK, mondayOf } from '@/modules/schedule/utils/weekday';

/** Mirror the server's limits in `schedule_editor::service`. */
const MAX_DAYS_BACK = 2 * 366;
const MAX_DAYS_AHEAD = 366;
/** What is wrong with a schedule mostly shows within its first days. */
const FIRST_DAYS = 7;

/** From when on a changed timetable holds. */
export type TimetableStart = 'today' | 'date' | 'correction';

export interface DayRange {
  min: string;
  max: string;
}

const daysFrom = (date: string, days: number) =>
  isoDate(addDays(parseIsoDate(date), days));

/** The first day that went by the timetable: the group's first has no start. */
export const firstDayOf = ({ startsOn, createdOn }: Timetable): string =>
  startsOn ?? createdOn;

/** Whether there are days before today that went by the timetable. */
export const hasPastDays = (timetable: Timetable, today: string): boolean =>
  firstDayOf(timetable) < today;

/** The days on which a timetable can start between two others. */
function rangeBetween(
  previousStart: string | null | undefined,
  nextStart: string | null | undefined,
  today: string,
): DayRange {
  const earliest = daysFrom(today, -MAX_DAYS_BACK);
  const latest = daysFrom(today, MAX_DAYS_AHEAD);
  const afterPrevious = previousStart && daysFrom(previousStart, 1);
  const beforeNext = nextStart && daysFrom(nextStart, -1);
  return {
    min: afterPrevious && afterPrevious > earliest ? afterPrevious : earliest,
    max: beforeNext && beforeNext < latest ? beforeNext : latest,
  };
}

const positionOf = ({ timetables }: Pick<Schedule, 'timetables'>, id: string) =>
  timetables.findIndex((timetable) => timetable.id === id);

/** The days on which another timetable can take the place of this one. */
export function startRangeAfter(
  schedule: Pick<Schedule, 'timetables'>,
  { id, startsOn }: Timetable,
  today: string,
): DayRange {
  const next = schedule.timetables[positionOf(schedule, id) + 1];
  return rangeBetween(startsOn, next?.startsOn, today);
}

/** The days a timetable can be moved to. */
export function startRangeOf(
  { timetables }: Pick<Schedule, 'timetables'>,
  { id }: Timetable,
  today: string,
): DayRange {
  const position = positionOf({ timetables }, id);
  return rangeBetween(
    timetables[position - 1]?.startsOn,
    timetables[position + 1]?.startsOn,
    today,
  );
}

/** Next Monday, as a new schedule mostly starts with a week. */
export function suggestedStart({ min, max }: DayRange, today: string): string {
  const monday = isoDate(addDays(mondayOf(parseIsoDate(today)), DAYS_PER_WEEK));
  if (monday > max) return max;
  return monday < min ? min : monday;
}

/** A timetable only just entered or started is more likely wrong than outdated. */
export function likelyStart(
  { startsOn, createdOn }: Timetable,
  today: string,
): TimetableStart {
  const since = startsOn && startsOn > createdOn ? startsOn : createdOn;
  return since > daysFrom(today, -FIRST_DAYS) ? 'correction' : 'today';
}

/** A day in a sentence or an option, with the year only if it is another one. */
export const formatStartDay = (
  date: string,
  today: string,
  locale: string,
  month: 'long' | 'short' = 'long',
): string =>
  new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month,
    year: date.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
  }).format(parseIsoDate(date));
