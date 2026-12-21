import type {
  Lesson,
  ScheduleSubject,
  Substitution,
} from '@/modules/schedule/types';
import {
  addDays,
  isoDate,
  parseIsoDate,
  mondayOf,
} from '@/modules/schedule/utils/weekday';
import { changedGroupLesson } from '@/modules/schedule/utils/substitutions';

export const changeRanges = ['all', 'upcoming', 'week', 'past'] as const;
export const changeKinds = [
  'all',
  'cancelled',
  'time',
  'room',
  'subject',
] as const;

export function scheduleChangeRows(
  changes: readonly Substitution[],
  lessons: readonly Lesson[],
  subjects: readonly ScheduleSubject[],
) {
  const byId = new Map(lessons.map((lesson) => [lesson.id, lesson]));
  return changes.map((change) => {
    const original = byId.get(change.lessonId);
    const lesson = original && changedGroupLesson(original, change, subjects);
    const monday = parseIsoDate(change.weekStart);
    return {
      change,
      original,
      lesson,
      date: isoDate(addDays(monday, (lesson?.day ?? change.day ?? 1) - 1)),
      originalDate: addDays(monday, (original?.day ?? 1) - 1),
    };
  });
}

function matchesKind(change: Substitution, kind: string) {
  if (kind === 'all') return true;
  if (change.cancelled) return kind === 'cancelled';
  if (kind === 'time') return !!(change.day || change.slot || change.duration);
  if (kind === 'room') return !!change.room;
  return kind === 'subject' && !!change.subject;
}

/** Start with today, then the next school days, followed by the most recent history. */
export function scheduleChangeDays<
  Row extends ReturnType<typeof scheduleChangeRows>[number],
>(rows: readonly Row[], range: string, kind: string, today: string) {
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
    day.sort((a, b) => (a.lesson?.slot ?? 0) - (b.lesson?.slot ?? 0));
  }
  return [...byDate].sort(([a], [b]) => {
    if (range === 'week') return a.localeCompare(b);
    const aPast = a < today;
    const bPast = b < today;
    if (aPast !== bPast) return aPast ? 1 : -1;
    return aPast ? b.localeCompare(a) : a.localeCompare(b);
  });
}
