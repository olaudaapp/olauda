import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { queryClient } from '@/api/queryClient';
import type { SubjectDto } from '@/api/schema';
import { subjectsQuery } from '@/modules/courses/utils/courseQueries';

/**
 * The subjects of one group, read from its own query, so a form for another
 * group leaves the subjects of the page behind it alone.
 */
export function useGroupSubjects(groupId: MaybeRefOrGetter<string | null>) {
  const query = useQuery(
    computed(() => {
      const id = toValue(groupId);
      return { ...subjectsQuery(id ?? ''), enabled: id !== null };
    }),
    queryClient,
  );

  const subjects = computed<SubjectDto[]>(() => query.data.value ?? []);
  const loading = computed(() => query.isLoading.value);
  const loadFailed = computed(() => query.isLoadingError.value);

  /** Dalton tasks offer only Dalton subjects, unless the group marked none. */
  const daltonSubjects = computed(() => {
    const marked = subjects.value.filter((s) => s.isDalton);
    return marked.length > 0 ? marked : subjects.value;
  });

  return { subjects, loading, loadFailed, daltonSubjects };
}
