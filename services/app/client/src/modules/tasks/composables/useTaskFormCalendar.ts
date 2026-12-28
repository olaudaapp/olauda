import { computed, type Ref } from 'vue';
import { storeToRefs } from 'pinia';
import { useQueries, useQuery } from '@tanstack/vue-query';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';
import type { Holiday, Substitution } from '@/modules/schedule/types';
import {
  holidaysQuery,
  scheduleQuery,
  substitutionsQuery,
} from '@/modules/schedule/utils/scheduleQueries';
import { scheduleConfigOrDefault } from '@/modules/schedule/utils/slotTimes';
import {
  addDays,
  isoDate,
  mondayOf,
  parseIsoDate,
} from '@/modules/schedule/utils/weekday';
import type { LessonCalendar } from '@/modules/tasks/utils/dueLesson';

const NO_SUBSTITUTIONS: readonly Substitution[] = [];

/** The Mondays of the weeks the days from `first` to `last` lie in. */
function weekStartsBetween(first: Date, last: Date): string[] {
  const weekStarts: string[] = [];
  for (
    let monday = mondayOf(first);
    monday <= last;
    monday = addDays(monday, 7)
  ) {
    weekStarts.push(isoDate(monday));
  }
  return weekStarts;
}

/**
 * The member's timetable as a new task's form looks into it: the days from
 * today up to `daysAhead` days later, and the day picked in the form. Changes
 * and holidays load per week and year, sharing the schedule page's cache.
 */
export function useTaskFormCalendar(
  groupId: Readonly<Ref<string>>,
  pickedDate: Readonly<Ref<string>>,
  now: Date,
  daysAhead: number,
) {
  const { user } = storeToRefs(useUserStore());
  const { findGroup } = useGroups();

  const lastDayAhead = addDays(now, daysAhead);
  const weekStartsAhead = weekStartsBetween(now, lastDayAhead);

  const weekStarts = computed(() => [
    ...new Set([
      ...weekStartsAhead,
      isoDate(mondayOf(parseIsoDate(pickedDate.value))),
    ]),
  ]);
  const years = computed(() => [
    ...new Set([
      now.getFullYear(),
      lastDayAhead.getFullYear(),
      parseIsoDate(pickedDate.value).getFullYear(),
    ]),
  ]);

  const schedule = useQuery(computed(() => scheduleQuery(groupId.value)));
  const substitutionResults = useQueries({
    queries: () =>
      weekStarts.value.map((weekStart) =>
        substitutionsQuery(groupId.value, { from: weekStart, to: weekStart }),
      ),
  });
  const holidayResults = useQueries({
    queries: () =>
      years.value.map((year) => holidaysQuery(groupId.value, year)),
  });

  const substitutionsByWeek = computed(
    () =>
      new Map(
        weekStarts.value.map((weekStart, index) => [
          weekStart,
          substitutionResults.value[index]?.data ?? NO_SUBSTITUTIONS,
        ]),
      ),
  );
  const holidays = computed<Holiday[]>(() =>
    holidayResults.value.flatMap((result) => result.data ?? []),
  );

  return computed<LessonCalendar>(() => ({
    lessons: schedule.data.value?.lessons ?? [],
    abWeeks: schedule.data.value?.abWeeks ?? null,
    substitutionsOfWeek: (weekStart) =>
      substitutionsByWeek.value.get(weekStart) ?? NO_SUBSTITUTIONS,
    holidays: holidays.value,
    courses: user.value?.courses ?? [],
    config: scheduleConfigOrDefault(findGroup(groupId.value)?.scheduleConfig),
  }));
}
