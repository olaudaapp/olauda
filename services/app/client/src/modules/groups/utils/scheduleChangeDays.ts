import type {
  Lesson,
  Schedule,
  ScheduleSubject,
  Substitution,
} from '@/modules/schedule/types';
import { takesPlaceIn } from '@/modules/schedule/utils/abWeeks';
import { abWeekOn, isInEffect } from '@/modules/schedule/utils/timetables';
import { addDays, isoDate, parseIsoDate } from '@/common/utils/isoDate';
import { mondayOf } from '@/modules/schedule/utils/weekday';
import { changedGroupLesson } from '@/modules/schedule/utils/substitutions';

export const changeRanges = ['upcoming', 'week', 'past', 'all'] as const;
export const changeKinds = [
  'all',
  'cancelled',
  'time',
  'room',
  'subject',
] as const;

export type ChangeRange = (typeof changeRanges)[number];
export type ChangeKind = (typeof changeKinds)[number];

/** The changes with their lessons, before and after. */
export function scheduleChangeRows(
  changes: readonly Substitution[],
  schedule: Pick<Schedule, 'timetables' | 'lessons' | 'abWeeks'>,
  subjects: readonly ScheduleSubject[],
) {
  /** Each lesson as every timetable has it. */
  const versionsOf = Map.groupBy(schedule.lessons, ({ id }) => id);
  return changes.flatMap((change) => {
    const monday = parseIsoDate(change.weekStart);
    const dateOf = ({ day }: Lesson) => isoDate(addDays(monday, day - 1));
    const original = versionsOf
      .get(change.lessonId)
      ?.find((lesson) => isInEffect(lesson, dateOf(lesson)));
    // A lesson the week's timetable does not have cannot change in it.
    if (!original) return [];
    // Once A and B weeks swapped, the week no longer has the changed lesson.
    if (!takesPlaceIn(original, abWeekOn(schedule, dateOf(original)))) {
      return [];
    }
    const lesson = changedGroupLesson(original, change, subjects);
    return {
      change,
      original,
      lesson,
      date: dateOf(lesson),
      originalDate: addDays(monday, original.day - 1),
    };
  });
}

function matchesKind(change: Substitution, kind: ChangeKind) {
  if (kind === 'all') return true;
  if (change.cancelled) return kind === 'cancelled';
  if (kind === 'time') return !!(change.day || change.slot || change.duration);
  if (kind === 'room') return !!change.room;
  return kind === 'subject' && !!change.subject;
}

/** Start with today, then the next school days, followed by the most recent history. */
export function scheduleChangeDays<
  Row extends ReturnType<typeof scheduleChangeRows>[number],
>(
  rows: readonly Row[],
  range: ChangeRange,
  kind: ChangeKind,
  today: string,
): [date: string, rows: Row[]][] {
  const monday = isoDate(mondayOf(parseIsoDate(today)));
  const byDate = new Map<string, Row[]>();
  for (const row of rows) {
    if (range === 'past' && row.date >= today) continue;
    if (range === 'upcoming' && row.date < today) continue;
    if (range === 'week' && row.change.weekStart !== monday) continue;
    if (!matchesKind(row.change, kind)) continue;
    const day = byDate.get(row.date);
    if (day) day.push(row);
    else byDate.set(row.date, [row]);
  }
  for (const day of byDate.values()) {
    day.sort((a, b) => a.lesson.slot - b.lesson.slot);
  }
  return [...byDate].sort(([a], [b]) => {
    if (range === 'week') return a.localeCompare(b);
    const aPast = a < today;
    const bPast = b < today;
    if (aPast !== bPast) return aPast ? 1 : -1;
    return aPast ? b.localeCompare(a) : a.localeCompare(b);
  });
}

/**
 * A day as a heading of the list: its weekday, or how near it is right around
 * today, and its date, with the year only when it is another one.
 */
export function changeDayHeading(
  date: string,
  today: string,
  locale: string,
): { name: string; date: string } {
  const day = parseIsoDate(date);
  const nearby = [-1, 0, 1].find(
    (offset) => isoDate(addDays(parseIsoDate(today), offset)) === date,
  );
  const name =
    nearby === undefined
      ? new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(day)
      : new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(
          nearby,
          'day',
        );
  return {
    // Standing alone, where many languages write it in lower case.
    name: name.charAt(0).toLocaleUpperCase(locale) + name.slice(1),
    date: new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'long',
      year: date.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
    }).format(day),
  };
}
