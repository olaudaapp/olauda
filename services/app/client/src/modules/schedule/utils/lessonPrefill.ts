import type { NotePrefill } from '@/modules/notes/types';
import type { Lesson } from '@/modules/schedule/types';
import type { TaskCategory, TaskPrefill } from '@/modules/tasks/types';
import { lessonCourseId, lessonSubjectId } from './lesson';

export interface LessonTaskPrefill {
  category?: TaskCategory;
  prefill: TaskPrefill;
}

/**
 * What a new task's form starts out with for a lesson on a YYYY-MM-DD date.
 * Cancelled lessons take no new tasks; a Dalton lesson opens a Dalton
 * assignment without a due date or subject.
 */
export function lessonTaskPrefill(
  lesson: Lesson,
  date: string,
): LessonTaskPrefill | null {
  if (lesson.cancelled) return null;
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
      lessonId: lesson._originalId ?? lesson.id,
      date,
    },
  };
}
