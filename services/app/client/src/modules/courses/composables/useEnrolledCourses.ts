import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import type { Course, Subject } from '@/modules/courses/stores/useSubjectStore';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { takenSubjectsFirst } from '@/modules/courses/utils/subjectOrder';

/**
 * Resolves the course the current user attends per subject of `subjects`, one
 * group's, so that course dropdowns can preselect it instead of starting out
 * empty, and subject dropdowns can lead with the user's subjects.
 */
export function useEnrolledCourses(
  subjects: MaybeRefOrGetter<readonly Subject[]>,
) {
  const userStore = useUserStore();

  // Enrollments pointing at courses the group no longer offers are dropped:
  // a select must never default to a value that is not one of its options.
  const enrolledCourseBySubjectId = computed(() => {
    const bySubject = new Map<string, Course>();

    for (const { subjectId, courseId } of userStore.user?.courses ?? []) {
      const course = toValue(subjects)
        .find((s) => s.id === subjectId)
        ?.courses.find((c) => c.id === courseId);

      if (course) bySubject.set(subjectId, course);
    }

    return bySubject;
  });

  /** Subject selects offer the user's own subjects first. */
  function userSubjectsFirst<Subject extends { id: string; category: string }>(
    subjects: readonly Subject[],
  ): Subject[] {
    if (!userStore.user) return [...subjects];
    return takenSubjectsFirst(
      subjects,
      new Set(enrolledCourseBySubjectId.value.keys()),
    );
  }

  function enrolledCourseForSubjectId(
    subjectId: string | null | undefined,
  ): Course | undefined {
    if (!subjectId) return undefined;
    return enrolledCourseBySubjectId.value.get(subjectId);
  }

  return {
    enrolledCourseBySubjectId,
    enrolledCourseForSubjectId,
    userSubjectsFirst,
  };
}
