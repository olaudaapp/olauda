import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useQueries } from '@tanstack/vue-query';
import { holidaysQuery } from '@/modules/schedule/utils/scheduleQueries';

/**
 * A group's days off in some years, as far as they have loaded. A run across
 * the new year comes with each of its years.
 */
export function useHolidays(
  groupId: MaybeRefOrGetter<string>,
  years: MaybeRefOrGetter<readonly number[]>,
) {
  const neededYears = computed(() => [...new Set(toValue(years))]);
  const results = useQueries({
    queries: () =>
      neededYears.value.map((year) => holidaysQuery(toValue(groupId), year)),
  });
  const resultByYear = computed(
    () =>
      new Map(
        neededYears.value.map((year, index) => [year, results.value[index]]),
      ),
  );

  /** Asks again for the years that failed to load. */
  function retry() {
    results.value
      .filter(({ isLoadingError }) => isLoadingError)
      .forEach((result) => void result.refetch());
  }

  return {
    holidays: computed(() => results.value.flatMap(({ data }) => data ?? [])),
    /** Until every year has loaded, or failed to. */
    isPending: computed(() => results.value.some(({ isPending }) => isPending)),
    isPendingIn: (year: number) => !!resultByYear.value.get(year)?.isPending,
    hasFailedIn: (year: number) =>
      !!resultByYear.value.get(year)?.isLoadingError,
    retry,
  };
}
