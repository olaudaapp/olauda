import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import type { Task } from '@/modules/tasks/types';
import { taskListQuery } from '@/modules/tasks/utils/taskQueries';

/**
 * Every exam of a subject, or of the whole group for a subject typed in by
 * hand, which the server cannot tell apart. Nothing loads without a subject.
 */
export function useSubjectExams(
  groupId: MaybeRefOrGetter<string>,
  subject: MaybeRefOrGetter<Pick<Task, 'subjectId'> | undefined>,
) {
  // Which list an exam is in is up to the member, who may have archived it or
  // never checked it off.
  const examsIn = (archived: boolean) =>
    useQuery(
      computed(() => ({
        ...taskListQuery(toValue(groupId), {
          category: 'exam',
          archived,
          subjectId: toValue(subject)?.subjectId ?? undefined,
          hideChecked: false,
          personalized: false,
        }),
        enabled: !!toValue(subject),
      })),
    );
  const current = examsIn(false);
  const archived = examsIn(true);

  return {
    exams: computed<Task[]>(() => [
      ...(current.data.value?.items ?? []),
      ...(archived.data.value?.items ?? []),
    ]),
    isPending: computed(
      () => current.isPending.value || archived.isPending.value,
    ),
  };
}
