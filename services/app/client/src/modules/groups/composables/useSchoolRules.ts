import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import type { GroupType, HolidayRegion } from '@/modules/groups/types';
import { schoolRulesQuery } from '@/modules/groups/utils/holidayRegionQueries';

/** How many written exams a day a limit allows where no law names a number. */
const USUAL_EXAM_LIMIT = 1;

/**
 * What the school law says where a group's school is. The last region's rules
 * stay until the next one's have loaded, so nothing flickers in between.
 */
export function useSchoolRules(
  region: MaybeRefOrGetter<HolidayRegion | null>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  const query = useQuery(
    computed(() => ({
      ...schoolRulesQuery(toValue(region)),
      enabled: toValue(enabled),
      placeholderData: keepPreviousData,
    })),
  );

  const hasAbitur = computed(() => query.data.value?.hasAbitur === true);

  /** Null where no law limits the written exams of a day. */
  const lawfulExamLimit = (groupType: GroupType): number | null =>
    query.data.value?.examsPerDay[groupType] ?? null;

  /** What a group limits its written exams of a day to, once it does. */
  const examLimit = (groupType: GroupType): number =>
    lawfulExamLimit(groupType) ?? USUAL_EXAM_LIMIT;

  return {
    loaded: computed(() => query.data.value !== undefined),
    hasAbitur,
    lawfulExamLimit,
    examLimit,
  };
}
