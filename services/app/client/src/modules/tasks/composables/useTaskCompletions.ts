import type { Ref } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { taskCompletionsQuery } from '@/modules/tasks/utils/taskQueries';

/**
 * How many others in the group completed each task. They are counted apart from
 * the member, whose own check can then count before the server has it.
 */
export function useTaskCompletions(
  groupId: string,
  isLoggedIn: Readonly<Ref<boolean>>,
) {
  const { data, isLoading } = useQuery({
    ...taskCompletionsQuery(groupId),
    enabled: isLoggedIn,
  });

  /** `undefined` where the group isn't told, as in a very small one. */
  function completedByOthers(taskId: string): number | undefined {
    const byOthers = data.value?.byOthers;
    return byOthers ? (byOthers[taskId] ?? 0) : undefined;
  }

  return { loading: isLoading, completedByOthers };
}
