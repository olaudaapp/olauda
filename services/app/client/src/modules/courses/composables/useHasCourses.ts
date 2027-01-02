import { computed, type MaybeRefOrGetter } from 'vue';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroupSubjects } from './useGroupSubjects';

/**
 * Whether the member takes a course of the group, without which there are none
 * of their own to show. That their setup is done doesn't tell: skipping it
 * completes it too.
 */
export function useHasCourses(groupId: MaybeRefOrGetter<string | null>) {
  const userStore = useUserStore();
  const { subjects } = useGroupSubjects(groupId);

  return computed(() =>
    subjects.value.some(({ courses }) =>
      courses.some(({ id }) => userStore.takenCourseIds.has(id)),
    ),
  );
}
