import { computed, type Ref } from 'vue';
import { storeToRefs } from 'pinia';
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import type { SubstitutionDto } from '@/api/schema';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';
import {
  scheduleQuery,
  substitutionsQuery,
} from '@/modules/schedule/utils/scheduleQueries';
import { scheduleOfGroup } from '@/modules/schedule/utils/timetables';
import type { Task } from '@/modules/tasks/types';
import { dueWeekRange, inDueOrder } from '@/modules/tasks/utils/dueLesson';

function byWeek(
  substitutions: readonly SubstitutionDto[],
): Map<string, SubstitutionDto[]> {
  const weeks = new Map<string, SubstitutionDto[]>();
  for (const substitution of substitutions) {
    const week = weeks.get(substitution.weekStart) ?? [];
    week.push(substitution);
    weeks.set(substitution.weekStart, week);
  }
  return weeks;
}

/**
 * The tasks with those due the same day in the order they are likely due in,
 * going by the group's schedule. When the schedule cannot be loaded, they keep
 * the order they came in.
 */
export function useTaskDueOrder(
  groupId: string,
  items: Readonly<Ref<Task[]>>,
  personalized: Readonly<Ref<boolean>>,
) {
  const { user } = storeToRefs(useUserStore());
  const { findGroup, timeZoneOf } = useGroups();

  const schedule = useQuery(scheduleQuery(groupId));

  const weekRange = computed(() =>
    dueWeekRange(items.value, timeZoneOf(groupId)),
  );
  const substitutions = useQuery(
    computed(() => ({
      ...substitutionsQuery(groupId, weekRange.value ?? { from: '', to: '' }),
      enabled: !!weekRange.value,
      // The order stays put while the changes of other weeks load.
      placeholderData: keepPreviousData,
      select: byWeek,
    })),
  );

  // Shown all courses, a member who picked theirs finds them before the
  // others' wherever the schedule leaves two tasks tied.
  const ownCoursesFirst = computed(
    () => !personalized.value && findGroup(groupId)?.courseSetup === 'done',
  );

  const orderedItems = computed(() =>
    inDueOrder(
      items.value,
      {
        ...(schedule.data.value ?? scheduleOfGroup(null)),
        substitutionsOfWeek: (weekStart) =>
          substitutions.data.value?.get(weekStart) ?? [],
        courses: user.value?.courses ?? [],
        timeZone: timeZoneOf(groupId),
      },
      { ownCoursesFirst: ownCoursesFirst.value },
    ),
  );

  /**
   * The schedule or its changes for the tasks' weeks have yet to arrive for
   * the first time, so the order would still change. Later loads keep the
   * previous data on screen and never count.
   */
  const settling = computed(
    () =>
      items.value.length > 0 &&
      (schedule.isPending.value ||
        (!!weekRange.value && substitutions.isPending.value)),
  );

  return { orderedItems, settling };
}
