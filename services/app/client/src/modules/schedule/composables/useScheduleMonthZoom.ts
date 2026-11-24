import { nextTick, ref, shallowRef, type Ref } from 'vue';
import { usePreferredReducedMotion } from '@vueuse/core';
import { GLIDE_EASING } from '@/common/utils/motion';
import { scrollKeepingTabBar } from '@/shell/composables/useTabBarScroll';
import type { MonthRow } from '@/modules/schedule/utils/monthWeeks';

/**
 * Long enough to follow the row the whole way, about as quick as a page push.
 * Held at its end until the views have swapped, so no frame shows the day
 * jumping back to where it started.
 */
const ZOOM_TIMING: KeyframeAnimationOptions = {
  duration: 450,
  easing: GLIDE_EASING,
  fill: 'forwards',
};

export type ScheduleView = 'day' | 'month';

/** The month view lifted out of the page while it parts around a row or closes over it. */
export interface MonthZoomStage {
  /** The row that turns into the day picker, or back into a week of its month. */
  row: MonthRow;
  /** Where the top of the month list sits on screen with the months at rest. */
  listTop: number;
  /** The bottom of the row's dates on screen with the months at rest, where they part. */
  splitAt: number;
  /** The day the row shows picked, as the day picker does; none once it rests among the months. */
  picked: string | null;
  /** Takes on its look at once rather than fading into it. */
  instant: boolean;
}

/** An element's look with the months at rest, and with them parted around the day. */
interface ZoomPart {
  el: Element;
  closed: Keyframe;
  open: Keyframe;
}

/** Where the months rest around a row, and where on screen that puts them. */
interface MonthRest {
  scrollTop: number;
  listTop: number;
  splitAt: number;
}

const shift = (y: number): Keyframe => ({ transform: `translateY(${y}px)` });
const clipAbove = (y: number): Keyframe => ({
  clipPath: `inset(${y}px 0 0 0)`,
});

const find = (root: ParentNode, selector: string) =>
  root.querySelector<HTMLElement>(selector);

const rowIn = (months: HTMLElement, { month, monday }: MonthRow) =>
  find(months, `[data-month="${month}"] [data-month-row="${monday}"]`);

/** The box of a row's dates, which line up with the day picker's. */
const datesOf = (row: HTMLElement) =>
  find(row, '[data-day-circle]')?.getBoundingClientRect() ?? null;

/** The space the tab bar covers at the bottom of the screen. */
const tabBarHeight = () =>
  parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue(
      '--tab-bar-height',
    ),
  ) || 0;

/**
 * Zooms between a day and the months around it. Out of a day, the months
 * close over it: the day sinks with its picker into the picker's week among
 * the months, while the months below rise from the bottom of the screen and
 * those above come down to meet it. Into a day, the months part around the
 * week picked: it rises into the day picker, carrying the day up from below,
 * and the months below fall off the screen.
 *
 * `dayView` and `monthView` are the elements of both views; the day view lies
 * beneath the month view while they zoom.
 */
export function useScheduleMonthZoom(
  dayView: Readonly<Ref<HTMLElement | null>>,
  monthView: Readonly<Ref<HTMLElement | null>>,
) {
  const reducedMotion = usePreferredReducedMotion();

  /** The view on screen, or the one being zoomed into. */
  const view = ref<ScheduleView>('day');
  const stage = shallowRef<MonthZoomStage | null>(null);

  /** The row a day was last opened from, and where on screen it was. */
  let leftAt: { row: MonthRow; top: number } | null = null;

  /*
   * Back where the months were left while the row shows there in full, so
   * stepping out of the day just opened returns to the same place; otherwise
   * with the row's month at the top of the view.
   */
  function restOf(months: HTMLElement, row: MonthRow): MonthRest | null {
    const list = find(months, '[data-month-list]');
    const weekdays = find(months, '[data-month-weekdays]');
    const rowEl = rowIn(months, row);
    const monthEl = find(months, `[data-month="${row.month}"]`);
    const dates = rowEl && datesOf(rowEl);
    if (!list || !weekdays || !rowEl || !monthEl || !dates) return null;

    const listBox = list.getBoundingClientRect();
    const offsetOf = (el: Element) =>
      el.getBoundingClientRect().top - listBox.top;
    // The list rests below the weekdays, wherever its layer is right now.
    const pageTop =
      months.getBoundingClientRect().top +
      window.scrollY +
      weekdays.offsetHeight;
    const viewTop =
      parseFloat(getComputedStyle(weekdays).top) + weekdays.offsetHeight;
    const viewBottom = window.innerHeight - tabBarHeight();

    const rowTop = pageTop + offsetOf(rowEl);
    const anchor = leftAt && rowIn(months, leftAt.row);
    const scrollLeftAt =
      leftAt && anchor ? pageTop + offsetOf(anchor) - leftAt.top : null;
    const showsRow =
      scrollLeftAt !== null &&
      rowTop - scrollLeftAt >= viewTop &&
      rowTop + rowEl.offsetHeight - scrollLeftAt <= viewBottom;
    const scrollTop =
      showsRow && scrollLeftAt !== null
        ? scrollLeftAt
        : Math.max(0, pageTop + offsetOf(monthEl) - viewTop);

    const listTop = pageTop - scrollTop;
    return {
      scrollTop,
      listTop,
      splitAt: listTop + dates.bottom - listBox.top,
    };
  }

  /*
   * The months above the row and the row itself rise with the curtain behind
   * them until the row covers the day picker; the months below fall off the
   * screen with theirs; the day comes up from below the row, into the gap
   * between. Only what is on screen with the months at rest moves: the rest
   * stays out of sight either way. The weekdays move onto the picker's
   * captions, should anything sit above the picker.
   */
  function partsOf(
    months: HTMLElement,
    day: HTMLElement,
    row: HTMLElement,
    restsScrolled: boolean,
  ): ZoomPart[] | null {
    const picker = find(day, '[data-day-picker]');
    const pickerDates = picker && find(picker, '[data-day-circle]');
    const layer = find(months, '[data-month-layer]');
    const weekdays = find(months, '[data-month-weekdays]');
    const fade = find(months, '[data-month-fade]');
    const above = find(months, '[data-month-curtain="above"]');
    const below = find(months, '[data-month-curtain="below"]');
    const dates = datesOf(row);
    if (
      !picker ||
      !pickerDates ||
      !layer ||
      !weekdays ||
      !fade ||
      !above ||
      !below ||
      !dates
    ) {
      return null;
    }

    const rise = dates.top - pickerDates.getBoundingClientRect().top;
    const fall = window.innerHeight - dates.bottom;
    const weekdaysTop = weekdays.getBoundingClientRect().top;
    const weekdayShift = picker.getBoundingClientRect().top - weekdaysTop;

    const rises = (el: Element): ZoomPart => ({
      el,
      closed: shift(0),
      open: shift(-rise),
    });
    const falls = (el: Element): ZoomPart => ({
      el,
      closed: shift(0),
      open: shift(fall),
    });
    const isOnScreen = (el: Element) => {
      const { top, bottom } = el.getBoundingClientRect();
      return bottom > 0 && top < window.innerHeight;
    };

    const blocks = Array.from(months.querySelectorAll('[data-month-block]'));
    const rowIndex = blocks.indexOf(row);
    const blockParts = blocks.flatMap((block, index) => {
      if (!isOnScreen(block)) return [];
      return [index <= rowIndex ? rises(block) : falls(block)];
    });
    return [
      rises(above),
      falls(below),
      ...blockParts,
      { el: day, closed: shift(rise), open: shift(0) },
      { el: weekdays, closed: shift(0), open: shift(weekdayShift) },
      {
        el: layer,
        closed: clipAbove(weekdaysTop),
        open: clipAbove(weekdaysTop + weekdayShift),
      },
      // The day picker has no fade below it until the day is scrolled.
      {
        el: fade,
        closed: { opacity: restsScrolled ? 1 : 0 },
        open: { opacity: 0 },
      },
    ];
  }

  /** Plays the zoom, then hands back how to let go of where it ended. */
  async function zoom(parts: ZoomPart[], opening: boolean) {
    const animations = parts.map(({ el, closed, open }) =>
      el.animate(opening ? [closed, open] : [open, closed], ZOOM_TIMING),
    );
    await Promise.allSettled(animations.map((animation) => animation.finished));
    return () => animations.forEach((animation) => animation.cancel());
  }

  /** Opens the day picked in `row` of the months, which part around it. */
  async function openDay(row: MonthRow, date: string) {
    const months = monthView.value;
    const day = dayView.value;
    const rowEl = months && rowIn(months, row);
    const list = months && find(months, '[data-month-list]');
    const dates = rowEl && datesOf(rowEl);
    if (stage.value || !day || !rowEl || !list || !dates) return;

    leftAt = { row, top: rowEl.getBoundingClientRect().top };
    const restsScrolled = window.scrollY > 0;
    view.value = 'day';
    if (reducedMotion.value !== 'reduce') {
      stage.value = {
        row,
        listTop: list.getBoundingClientRect().top,
        splitAt: dates.bottom,
        picked: date,
        instant: false,
      };
    }
    await nextTick();
    // The day opens at its top, with the months lifted out of the page.
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (!stage.value) return;

    const parts = partsOf(months, day, rowEl, restsScrolled);
    const release = parts ? await zoom(parts, true) : null;
    stage.value = null;
    await nextTick();
    release?.();
  }

  /** Closes the months over the day shown, which sinks into `row`. */
  async function openMonths(row: MonthRow, date: string) {
    const months = monthView.value;
    const day = dayView.value;
    if (stage.value || !months || !day) return;

    view.value = 'month';
    if (reducedMotion.value === 'reduce') {
      await nextTick();
      const rest = restOf(months, row);
      if (rest) {
        scrollKeepingTabBar(() =>
          window.scrollTo({ top: rest.scrollTop, behavior: 'instant' }),
        );
      }
      return;
    }

    // Lifted out of the page with the row as the day picker shows it, until
    // it is known where the months come to rest.
    const lifted = { row, picked: date, instant: true };
    stage.value = { ...lifted, listTop: 0, splitAt: 0 };
    await nextTick();
    const rest = restOf(months, row);
    const rowEl = rowIn(months, row);
    if (!rest || !rowEl) {
      stage.value = null;
      return;
    }
    stage.value = { ...lifted, listTop: rest.listTop, splitAt: rest.splitAt };
    await nextTick();
    const parts = partsOf(months, day, rowEl, rest.scrollTop > 0);

    // The row lets go of the day on the way, as the day picker would.
    stage.value = {
      row,
      listTop: rest.listTop,
      splitAt: rest.splitAt,
      picked: null,
      instant: false,
    };
    await nextTick();
    const release = parts ? await zoom(parts, false) : null;
    stage.value = null;
    await nextTick();
    // Left for another page on the way, the window is that page's now.
    if (months.isConnected) {
      scrollKeepingTabBar(() =>
        window.scrollTo({ top: rest.scrollTop, behavior: 'instant' }),
      );
    }
    release?.();
  }

  return { view, stage, openDay, openMonths };
}
