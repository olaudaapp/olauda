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

/** A school day's open tasks: assignments apart from exams. */
export interface OpenTaskCounts {
  assignments: number;
  exams: number;
}

const NO_OPEN_TASKS: OpenTaskCounts = { assignments: 0, exams: 0 };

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

  const checkedIds = computed(() => new Set(checks.data.value?.itemIds));
  const countsByDay = computed(() => {
    const counts = new Map<string, OpenTaskCounts>();
    const timeZone = timeZoneOf(groupId);
    for (const task of tasks.data.value?.items ?? []) {
      if (checkedIds.value.has(task.id)) continue;
      const day = schoolDayOf(new Date(task.dueDate), timeZone);
      let dayCounts = counts.get(day);
      if (!dayCounts) {
        dayCounts = { assignments: 0, exams: 0 };
        counts.set(day, dayCounts);
      }
      if (task.category === 'exam') dayCounts.exams += 1;
      else dayCounts.assignments += 1;
    }
    return counts;
  });

  const hasLoaded = computed(
    () => !!tasks.data.value && (!isLoggedIn.value || !!checks.data.value),
  );

  /** Undefined until the tasks and the member's checks have loaded. */
  const openTasksOn = (isoDate: string): OpenTaskCounts | undefined =>
    hasLoaded.value
      ? (countsByDay.value.get(isoDate) ?? NO_OPEN_TASKS)
      : undefined;

  /** Whether the group has any task at all, archived or in other courses included. */
  const groupHasTasks = computed(() => !!tasks.data.value?.hasAnyItems);

  return { openTasksOn, groupHasTasks, tasks };
}
