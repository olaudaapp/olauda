import type { AbWeek, AbWeeks, Lesson } from '@/modules/schedule/types';
import { parseIsoDate } from '@/common/utils/isoDate';
import { weeksBetween } from './weekday';

export const AB_WEEKS: readonly AbWeek[] = ['A', 'B'];

const otherAbWeek = (week: AbWeek): AbWeek => (week === 'A' ? 'B' : 'A');

/**
 * Whether the week starting on a Monday is an A or a B week, as the server
 * decides it: they alternate from each known week on until the next one, and
 * back from the first. Null where that is not known, or in a group without
 * them.
 */
export function abWeekOf(
  abWeeks: AbWeeks | null,
  monday: string,
): AbWeek | null {
  const known = abWeeks?.findLast(({ from }) => from <= monday) ?? abWeeks?.[0];
  if (!known) return null;
  const weeks = weeksBetween(parseIsoDate(known.from), parseIsoDate(monday));
  return weeks % 2 === 0 ? known.week : otherAbWeek(known.week);
}

/**
 * The weeks with one of them set, from which on they alternate until the next
 * one that was set. Set to what it is anyway, it needs no entry of its own.
 */
export function withAbWeek(
  abWeeks: AbWeeks,
  monday: string,
  week: AbWeek,
): AbWeeks {
  const others = abWeeks.filter(({ from }) => from !== monday);
  if (abWeekOf(others, monday) === week) return others;
  return [...others, { from: monday, week }].sort((a, b) =>
    a.from.localeCompare(b.from),
  );
}

/** Whether a lesson takes place in a week; every one does where it is neither. */
export const takesPlaceIn = (
  { abWeek }: Pick<Lesson, 'abWeek'>,
  week: AbWeek | null,
): boolean => !abWeek || !week || abWeek === week;

/** The week lessons at the same time leave to others, if they are all in one. */
export function freeAbWeek(
  lessons: readonly Pick<Lesson, 'abWeek'>[],
): AbWeek | null {
  const [first] = lessons;
  if (!first?.abWeek) return null;
  return lessons.every(({ abWeek }) => abWeek === first.abWeek)
    ? otherAbWeek(first.abWeek)
    : null;
}
