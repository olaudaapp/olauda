import { computed, nextTick, ref, type Ref } from 'vue';
import { useEventListener } from '@vueuse/core';
import { scrollKeepingTabBar } from '@/shell/composables/useTabBarScroll';

/** Months rendered on either side of the one asked for, and added at a time. */
const MONTHS_AROUND = 12;
/** How close to either end of the months a scroll comes before more are added, in screen heights. */
const EXTEND_WITHIN_SCREENS = 2;

/**
 * The months the month view renders: a stretch around the month asked for,
 * growing at either end as the page is scrolled towards it, so the months run
 * on without end.
 *
 * `isResting` is whether the month view is in the page, which is then
 * scrolled through the months and kept in place as months are added above.
 */
export function useScheduleMonthRange(
  monthView: Readonly<Ref<HTMLElement | null>>,
  isResting: Readonly<Ref<boolean>>,
) {
  const firstMonth = ref(0);
  const lastMonth = ref(-1);

  const months = computed(() =>
    Array.from(
      { length: lastMonth.value - firstMonth.value + 1 },
      (_, index) => firstMonth.value + index,
    ),
  );

  const monthEl = (month: number) =>
    monthView.value?.querySelector<HTMLElement>(`[data-month="${month}"]`) ??
    null;

  /** Months added above keep the ones on screen where they are. */
  async function prepend(count: number) {
    const anchor = monthEl(firstMonth.value);
    const anchorTop = anchor?.getBoundingClientRect().top;
    firstMonth.value -= count;
    await nextTick();
    if (!isResting.value || !anchor || anchorTop === undefined) return;
    scrollKeepingTabBar(() =>
      window.scrollBy({
        top: anchor.getBoundingClientRect().top - anchorTop,
        behavior: 'instant',
      }),
    );
  }

  /**
   * Renders `month` with the months around it. Out of sight, months far from
   * the rendered ones start the stretch over rather than fill the gap.
   */
  async function include(month: number) {
    const first = month - MONTHS_AROUND;
    const last = month + MONTHS_AROUND;
    const isFar = last < firstMonth.value - 1 || first > lastMonth.value + 1;
    if (lastMonth.value < firstMonth.value || (isFar && !isResting.value)) {
      firstMonth.value = first;
      lastMonth.value = last;
      await nextTick();
      return;
    }
    lastMonth.value = Math.max(lastMonth.value, last);
    if (first < firstMonth.value) await prepend(firstMonth.value - first);
    else await nextTick();
  }

  let isExtending = false;
  async function extendNearEnds() {
    if (!isResting.value || isExtending) return;
    const margin = window.innerHeight * EXTEND_WITHIN_SCREENS;
    const leftBelow =
      document.documentElement.scrollHeight -
      window.scrollY -
      window.innerHeight;
    if (leftBelow >= margin && window.scrollY >= margin) return;

    isExtending = true;
    if (leftBelow < margin) lastMonth.value += MONTHS_AROUND;
    if (window.scrollY < margin) await prepend(MONTHS_AROUND);
    else await nextTick();
    isExtending = false;
  }
  useEventListener(window, 'scroll', () => void extendNearEnds(), {
    passive: true,
  });

  /** Scrolls the month view so `month` starts right below the weekdays. */
  function scrollToMonth(month: number, behavior: ScrollBehavior) {
    const weekdays = monthView.value?.querySelector('[data-month-weekdays]');
    const top = monthEl(month)?.getBoundingClientRect().top;
    if (!weekdays || top === undefined) return;
    window.scrollTo({
      top: window.scrollY + top - weekdays.getBoundingClientRect().bottom,
      behavior,
    });
  }

  return { months, include, scrollToMonth };
}
