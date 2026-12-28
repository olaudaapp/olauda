import { computed } from 'vue';
import { useNow } from '@vueuse/core';
import { useQuery } from '@tanstack/vue-query';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { subjectsQuery } from '@/modules/courses/utils/courseQueries';
import {
  scheduleQuery,
  substitutionsQuery,
} from '@/modules/schedule/utils/scheduleQueries';
import { personalLessons } from '@/modules/schedule/utils/personalLessons';
import { lessonsOfWeek } from '@/modules/schedule/utils/substitutions';
import { daltonTimeAt } from '@/modules/schedule/utils/daltonTime';
import { isoDate, mondayOf } from '@/modules/schedule/utils/weekday';
import { useScheduleDisplay } from './useScheduleDisplay';

const NOW_INTERVAL_MS = 30 * 1000;

/**
 * Today's Dalton time while it is coming up or running, for pages outside
 * the schedule. Loads quietly: a page that only hints at Dalton shows no
 * schedule errors.
 */
export function useDaltonTime() {
  const userStore = useUserStore();
  const groupId = useGroupPageId();
  const { findGroup, activeGroupDaltonEnabled } = useGroups();
  const { scheduleConfig, schedulesCoursesIndividually } = useScheduleDisplay();
  const now = useNow({ interval: NOW_INTERVAL_MS });

  const weekKey = computed(() => isoDate(mondayOf(now.value)));

  const scheduleResult = useQuery({
    ...scheduleQuery(groupId),
    enabled: activeGroupDaltonEnabled,
  });
  const subjectsResult = useQuery({
    ...subjectsQuery(groupId),
    enabled: activeGroupDaltonEnabled,
  });
  const substitutionsResult = useQuery(
    computed(() => ({
      ...substitutionsQuery(groupId, {
        from: weekKey.value,
        to: weekKey.value,
      }),
      enabled: activeGroupDaltonEnabled.value,
    })),
  );

  const takenCourseIds = computed(
    () =>
      new Set((userStore.user?.courses ?? []).map(({ courseId }) => courseId)),
  );

  // Split into the member's own courses whatever their view setting, so a
  // lesson of a subject counts as one of their courses either way.
  const todaysLessons = computed(() => {
    const schedule = scheduleResult.data.value;
    const substitutions = substitutionsResult.data.value;
    if (!schedule || !substitutions) return [];
    const { lessons } = personalLessons(
      schedule.lessons,
      subjectsResult.data.value ?? [],
      {
        courseIds: takenCourseIds.value,
        hasCourseSelection: findGroup(groupId)?.courseSetup === 'done',
        isPersonalized: true,
        schedulesCoursesIndividually: schedulesCoursesIndividually.value,
      },
    );
    return lessonsOfWeek(
      { lessons, abWeeks: schedule.abWeeks ?? null },
      weekKey.value,
      substitutions,
    );
  });

  const daltonTime = computed(() => {
    if (!activeGroupDaltonEnabled.value) return null;
    const time = daltonTimeAt(
      todaysLessons.value,
      scheduleConfig.value,
      takenCourseIds.value,
      now.value,
    );
    return time && { ...time, date: isoDate(now.value) };
  });

  return { daltonTime };
}
