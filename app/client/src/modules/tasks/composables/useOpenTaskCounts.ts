import { computed, type Ref } from 'vue';
import { storeToRefs } from 'pinia';
import { useQuery } from '@tanstack/vue-query';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { schoolDayOf } from '@/modules/tasks/utils/dueDate';
import {
  taskChecksQuery,
  taskListQuery,
} from '@/modules/tasks/utils/taskQueries';

/**
 * How many of the group's tasks are still open on each school day. Checks
 * come from the member's own marks rather than the server's filter, so a
 * task checked off elsewhere drops out at once. Only checked tasks archive
 * on their own, so the current list holds every open one.
 */
export function useOpenTaskCounts(
  groupId: string,
  personalized: Readonly<Ref<boolean>>,
) {
  const { isLoggedIn } = storeToRefs(useUserStore());
  const { timeZoneOf } = useGroups();

  const tasks = useQuery(
    computed(() =>
      taskListQuery(groupId, {
        archived: false,
        hideChecked: false,
        personalized: personalized.value,
      }),
    ),
  );
  const checks = useQuery({ ...taskChecksQuery(), enabled: isLoggedIn });

  const countsByDay = computed(() => {
    const checkedIds = new Set(checks.data.value?.itemIds);
    const counts = new Map<string, number>();
    const timeZone = timeZoneOf(groupId);
    for (const task of tasks.data.value?.items ?? []) {
      if (checkedIds.has(task.id)) continue;
      const day = schoolDayOf(new Date(task.dueDate), timeZone);
      counts.set(day, (counts.get(day) ?? 0) + 1);
    }
    return counts;
  });

  const hasLoaded = computed(
    () => !!tasks.data.value && (!isLoggedIn.value || !!checks.data.value),
  );

  /** Undefined until the tasks and the member's checks have loaded. */
  const openTaskCountOn = (isoDate: string): number | undefined =>
    hasLoaded.value ? (countsByDay.value.get(isoDate) ?? 0) : undefined;

  return { openTaskCountOn };
}
