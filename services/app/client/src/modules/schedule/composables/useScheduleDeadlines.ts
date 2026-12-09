import { computed, type Ref } from 'vue';
import { storeToRefs } from 'pinia';
import { useQuery } from '@tanstack/vue-query';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';
import type { Task } from '@/modules/tasks/types';
import {
  taskChecksQuery,
  taskListQuery,
} from '@/modules/tasks/utils/taskQueries';
import { schoolDayOf } from '@/modules/tasks/utils/dueDate';
import { assignmentDeadlineMinutes } from '@/modules/tasks/utils/taskTiming';
import {
  deadlinesAfterDayEnd,
  type ScheduleDeadline,
} from '@/modules/schedule/utils/deadlines';

const NO_DEADLINES: readonly ScheduleDeadline[] = [];

/**
 * Assignment deadlines shown below end of day in the schedule. Reads both the
 * active list and checked tasks that have already auto-archived on their due
 * day, so completed deadlines stay visible in success color.
 */
export function useScheduleDeadlines(
  groupId: string,
  personalized: Readonly<Ref<boolean>>,
  enabled: boolean,
) {
  const { isLoggedIn } = storeToRefs(useUserStore());
  const { timeZoneOf } = useGroups();

  const currentTasks = useQuery(
    computed(() => ({
      ...taskListQuery(groupId, {
        archived: false,
        hideChecked: false,
        personalized: personalized.value,
      }),
      enabled,
    })),
  );
  const archivedTasks = useQuery(
    computed(() => ({
      ...taskListQuery(groupId, {
        archived: true,
        hideChecked: false,
        personalized: personalized.value,
      }),
      enabled: enabled && isLoggedIn.value,
    })),
  );
  const checks = useQuery({
    ...taskChecksQuery(),
    enabled: computed(() => enabled && isLoggedIn.value),
  });

  const checkedIds = computed(() => new Set(checks.data.value?.itemIds ?? []));

  // Deduplicated by id, indexed by school day so each day's lookup is O(1).
  const deadlineTasksByDate = computed(() => {
    const byDate = new Map<string, Task[]>();
    if (!enabled) return byDate;
    const seen = new Set<string>();
    const timeZone = timeZoneOf(groupId);
    const add = (task: Task) => {
      if (seen.has(task.id) || assignmentDeadlineMinutes(task) === null) return;
      seen.add(task.id);
      const day = schoolDayOf(new Date(task.dueDate), timeZone);
      const list = byDate.get(day);
      if (list) list.push(task);
      else byDate.set(day, [task]);
    };

    for (const task of currentTasks.data.value?.items ?? []) add(task);
    for (const task of archivedTasks.data.value?.items ?? []) {
      if (checkedIds.value.has(task.id)) add(task);
    }
    return byDate;
  });

  const deadlinesAfter = (
    date: string,
    dayEndMinutes: number | null,
  ): readonly ScheduleDeadline[] => {
    const tasks = deadlineTasksByDate.value.get(date);
    if (!tasks || dayEndMinutes === null) return NO_DEADLINES;
    return deadlinesAfterDayEnd(
      tasks,
      checkedIds.value,
      date,
      dayEndMinutes,
      timeZoneOf(groupId),
    );
  };

  return { deadlinesAfter };
}
