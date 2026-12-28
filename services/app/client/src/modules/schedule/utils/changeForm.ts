import type {
  Lesson,
  ScheduleCourse,
  Substitution,
} from '@/modules/schedule/types';

// A cleared number input hands `v-model.number` back an empty string.
export const emptyChangeForm = () => ({
  courseId: '',
  subject: '',
  room: '',
  slot: '' as number | '',
  duration: '' as number | '',
  day: null as number | null,
  cancelled: false,
});

export type ChangeForm = ReturnType<typeof emptyChangeForm>;

/**
 * The course a new change starts out for. Members see a lesson of a whole
 * subject as their own course's, so changing it there must not reach the
 * other courses. A subject's only course has none beside it, and a change for
 * everyone also reaches those who see the lesson without a course.
 */
function newChangeCourse(
  shownCourseId: string | null,
  subjectCourses: readonly ScheduleCourse[],
): string {
  return (subjectCourses.length > 1 && shownCourseId) || '';
}

/**
 * The form as the lesson's existing change fills it in, or for a new one. The
 * lesson's own day stands for "no change", just as the day picker treats it.
 */
export function changeFormOf(
  lesson: Lesson,
  change: Substitution | null,
  shownCourseId: string | null,
  subjectCourses: readonly ScheduleCourse[],
): ChangeForm {
  if (!change) {
    return {
      ...emptyChangeForm(),
      courseId:
        lesson.courseId ?? newChangeCourse(shownCourseId, subjectCourses),
    };
  }
  const day = change.day ?? null;
  return {
    courseId: change.courseId ?? lesson.courseId ?? '',
    subject: change.subject ?? '',
    room: change.room ?? '',
    slot: change.slot ?? '',
    duration: change.duration ?? '',
    day: day === lesson.day ? null : day,
    cancelled: change.cancelled,
  };
}
