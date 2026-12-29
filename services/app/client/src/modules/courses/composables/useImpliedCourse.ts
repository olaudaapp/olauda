import {
  computed,
  inject,
  provide,
  toValue,
  type InjectionKey,
  type MaybeRefOrGetter,
} from 'vue';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupSubjects } from './useGroupSubjects';

export interface CourseOfSubject {
  subjectId?: string | null;
  courseId?: string | null;
}

type IsImplied = (item: CourseOfSubject) => boolean;

// Shared via the global symbol registry so Vite HMR reloading this module
// does not mismatch the key already provided by a kept-alive page.
const IMPLIED_COURSE_KEY: InjectionKey<IsImplied> = Symbol.for(
  'olauda:implied-course',
);

/**
 * Looks up the group's courses once for all cards and lessons below, which
 * would otherwise each watch them. A course goes without saying when its
 * subject offers no other one, or when the member only sees their own courses
 * and this is one of them.
 */
export function provideImpliedCourses(groupId: MaybeRefOrGetter<string>) {
  const { subjects } = useGroupSubjects(groupId);
  const userStore = useUserStore();
  const { findGroup } = useGroups();

  provide(IMPLIED_COURSE_KEY, ({ subjectId, courseId }) => {
    if (!subjectId || !courseId) return false;

    const personalized = findGroup(toValue(groupId))?.personalized ?? false;
    const takes = userStore.user?.courses.some((c) => c.courseId === courseId);
    if (personalized && takes) return true;

    return subjects.value.find((s) => s.id === subjectId)?.courses.length === 1;
  });
}

/** Never where no page provides the courses, such as on a shared task. */
export function useImpliedCourse(item: MaybeRefOrGetter<CourseOfSubject>) {
  const isImplied = inject(IMPLIED_COURSE_KEY, () => false);
  return computed(() => isImplied(toValue(item)));
}
