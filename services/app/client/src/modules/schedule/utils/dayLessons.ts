import type { Lesson, LessonGroup } from '@/modules/schedule/types';
import {
  lessonsSlotRange,
  type SlotRange,
} from '@/modules/schedule/utils/lesson';

/** Lessons in a row that read as one, such as a double period. */
export interface DayLessonRow extends SlotRange {
  /** Parallel lessons, of which the member attends one or all are unknown. */
  lessons: readonly Lesson[];
}

const isSameLesson = (a: Lesson, b: Lesson) =>
  a.subjectId === b.subjectId &&
  a.courseId === b.courseId &&
  a.isDalton === b.isDalton &&
  a.subject === b.subject &&
  a.room === b.room &&
  !!a.cancelled === !!b.cancelled;

const readsAsOne = (a: readonly Lesson[], b: readonly Lesson[]) =>
  a.length === b.length &&
  a.every((lesson, index) => isSameLesson(lesson, b[index]!));

/** Of parallel lessons those of the member's own courses, else every one they attend. */
function attendedOf(
  lessons: readonly Lesson[],
  takenCourseIds: ReadonlySet<string>,
): Lesson[] {
  const attended = lessons.filter((lesson) => !lesson.outsideCourseSelection);
  const own = attended.filter(
    ({ courseId }) => !!courseId && takenCourseIds.has(courseId),
  );
  return own.length > 0 ? own : attended;
}

/** The lessons of a day as a plain list shows them, earliest first. */
export function dayLessonRows(
  groups: readonly LessonGroup[],
  day: number,
  takenCourseIds: ReadonlySet<string>,
): DayLessonRow[] {
  const rows: DayLessonRow[] = [];
  for (const group of groups) {
    if (group.day !== day) continue;
    const lessons = attendedOf(group.lessons, takenCourseIds);
    if (lessons.length === 0) continue;
    const range = lessonsSlotRange(lessons);
    const previous = rows.at(-1);
    if (
      previous &&
      previous.lastSlot + 1 === range.firstSlot &&
      readsAsOne(previous.lessons, lessons)
    ) {
      previous.lastSlot = range.lastSlot;
    } else {
      rows.push({ ...range, lessons });
    }
  }
  return rows;
}
