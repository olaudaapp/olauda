import { computed, type MaybeRefOrGetter, toValue } from 'vue';
import { useSubjectStore } from '@/modules/courses/stores/useSubjectStore';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';

export interface CourseOfSubject {
  subjectId?: string | null;
  courseId?: string | null;
}

/**
 * A course goes without saying when its subject offers no other one, or when
 * the member only sees their own courses and this is one of them.
 */
export function useImpliedCourse(item: MaybeRefOrGetter<CourseOfSubject>) {
  const subjectStore = useSubjectStore();
  const userStore = useUserStore();
  const { findGroup } = useGroups();

  return computed(() => {
    const { subjectId, courseId } = toValue(item);
    if (!subjectId || !courseId) return false;

    const user = userStore.user;
    const personalized = findGroup(subjectStore.groupId)?.personalized ?? false;
    if (personalized && user?.courses.some((c) => c.courseId === courseId))
      return true;

    return (
      subjectStore.subjects.find((s) => s.id === subjectId)?.courses.length ===
      1
    );
  });
}
