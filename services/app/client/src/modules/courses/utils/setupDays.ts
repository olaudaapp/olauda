import type { CourseState } from './courseResolution';

export interface SetupDayLesson {
  day: number;
  courseId?: string | null;
}

/** True when `day` still has at least one selectable undecided course lesson. */
export function dayHasOpenLessons(
  lessons: readonly SetupDayLesson[],
  states: ReadonlyMap<string, CourseState>,
  day: number,
): boolean {
  return lessons.some(
    (lesson) =>
      Number(lesson.day) === day &&
      !!lesson.courseId &&
      states.get(lesson.courseId) === 'open',
  );
}

/**
 * After picking on `currentIndex`, returns the next day index that still has
 * undecided lessons when the current day is done, or `null` if the current day
 * still has open lessons (or every day is settled).
 */
export function nextOpenDayIndex(
  days: readonly number[],
  currentIndex: number,
  lessons: readonly SetupDayLesson[],
  states: ReadonlyMap<string, CourseState>,
): number | null {
  const currentDay = days[currentIndex];
  if (currentDay === undefined) return null;
  if (dayHasOpenLessons(lessons, states, currentDay)) return null;

  for (let offset = 1; offset < days.length; offset++) {
    const index = (currentIndex + offset) % days.length;
    if (dayHasOpenLessons(lessons, states, days[index]!)) return index;
  }
  return null;
}
