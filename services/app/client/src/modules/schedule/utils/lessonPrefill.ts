import type { NotePrefill } from '@/modules/notes/types';
import type { Lesson } from '@/modules/schedule/types';
import type { TaskCategory, TaskPrefill } from '@/modules/tasks/types';
import { lessonCourseId, lessonSubjectId, scheduledLessonId } from './lesson';

export interface LessonTaskPrefill {
  category?: TaskCategory;
  prefill: TaskPrefill;
}

/**
 * What a new task's form starts out with for a lesson on a YYYY-MM-DD date.
 * Cancelled lessons suggest no new task.
 */
export function lessonTaskPrefill(
  lesson: Lesson,
  date: string,
): LessonTaskPrefill | null {
  return lesson.cancelled ? null : lessonTaskDefaults(lesson, date);
}

/**
 * The defaults of a task added from a lesson, a cancelled one included. A
 * Dalton lesson opens a Dalton assignment without a due date or subject.
 */
export function lessonTaskDefaults(
  lesson: Lesson,
  date: string,
): LessonTaskPrefill {
  if (lesson.isDalton) {
    return {
      category: 'assignment',
      prefill: { type: 'dalton' },
    };
  }
  return {
    prefill: {
      subjectId: lessonSubjectId(lesson) ?? undefined,
      courseId: lessonCourseId(lesson) ?? undefined,
      dueDate: date,
    },
  };
}

/**
 * What a new note's form starts out with for a lesson on a YYYY-MM-DD date.
 * Cancelled lessons, Dalton lessons, and lessons without a subject take no notes.
 */
export function lessonNotePrefill(
  lesson: Lesson,
  date: string,
): NotePrefill | null {
  const subjectId = lessonSubjectId(lesson);
  if (lesson.cancelled || lesson.isDalton || !subjectId) return null;
  return {
    subjectId,
    courseId: lessonCourseId(lesson) ?? undefined,
    lesson: {
      lessonId: scheduledLessonId(lesson),
      date,
    },
  };
}
