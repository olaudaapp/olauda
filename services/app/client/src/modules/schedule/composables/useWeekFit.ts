import { computed, toValue, type MaybeRefOrGetter, type Ref } from 'vue';
import { useElementSize } from '@vueuse/core';
import { fitsWeek } from '@/modules/schedule/utils/weekGrid';

/**
 * Whether a week of so many days is readable side by side in an element, which
 * otherwise shows one day at a time. Null until the element is measured.
 */
export function useWeekFit(
  element: Readonly<Ref<HTMLElement | null>>,
  dayCount: MaybeRefOrGetter<number>,
) {
  const { width } = useElementSize(element);
  return computed(() =>
    width.value > 0 ? fitsWeek(width.value, toValue(dayCount)) : null,
  );
}
