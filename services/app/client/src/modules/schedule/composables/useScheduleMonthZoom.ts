import { nextTick, ref, shallowRef, type Ref } from 'vue';
import { useEventListener, usePreferredReducedMotion } from '@vueuse/core';
import { clamp } from '@/common/utils/clamp';
import { Spring, springSteps, type SpringConfig } from '@/common/utils/spring';
import { scrollKeepingTabBar } from '@/shell/composables/useTabBarScroll';
import type { MonthRow } from '@/modules/schedule/utils/monthWeeks';
import { allFinished } from '@/common/utils/motion';

/**
 * Quick off the mark, so the tap is answered at once, then a long, soft
 * landing. Damped just enough that the months settle without a visible swing.
 */
const ZOOM: SpringConfig = { response: 0.5, dampingRatio: 0.9 };
/** The share of the way too short to see, about a pixel of the longest. */
const ZOOM_REST = 0.002;
/** Between two samples the browser moves in a straight line, too short here to tell from the curve. */
const ZOOM_STEP_MS = 16;

/** How blurred the day is while the months cover it, in px. */
const COVERED_DAY_BLUR = 6;

const nextFrame = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

export type ScheduleView = 'day' | 'month';

/** The month view lifted out of the page while it parts around a row or closes over it. */
export interface MonthZoomStage {
  /** The row that turns into the day picker, or back into a week of its month. */
  row: MonthRow;
  /** Where the top of the month list sits on screen with the months at rest. */
  listTop: number;
  /** The bottom of the row's dates on screen with the months at rest, where the upper curtain ends. */
  aboveBottom: number;
  /** The bottom of the row itself on screen with the months at rest, flush with the next row's separator. */
  belowTop: number;
  /** Where the month layer clips above the weekdays, leaving the header clear. */
  clipTop: number;
  /** Whether the scrolled fade below the weekdays was shown at rest. */
  hasFade: boolean;
  /** The day the row shows picked, as the day picker does; none once it rests among the months. */
  picked: string | null;
  /** Takes on its look at once rather than fading into it. */
  instant: boolean;
}

/**
 * An element that moves with the zoom, and its look at every point of it:
 * from 0, the months at rest, to 1, parted around the day.
 */
interface ZoomPart {
  el: Element;
  lookAt: (parted: number) => Keyframe;
}

/** A zoom on its way, which can turn around at any point. */
interface Zoom {
  row: MonthRow;
  months: HTMLElement;
  /** Where the page is scrolled to with the months at rest. */
  scrollTop: number;
  parts: ZoomPart[];
  /** How far the months are parted, on the clock of `animations`. */
  parted: Spring;
  animations: Animation[];
}

/** Where the months rest around a row, and where on screen that puts them. */
interface MonthRest {
  scrollTop: number;
  listTop: number;
  aboveBottom: number;
  belowTop: number;
  weekdaysTop: number;
}

/** A zoom yet to set off, with the months parted as far as `parted`. */
function zoomOf(
  zoom: Pick<Zoom, 'row' | 'months' | 'scrollTop' | 'parts'>,
  parted: number,
): Zoom {
  const spring = new Spring(ZOOM, ZOOM_REST);
  spring.jump(parted);
  return { ...zoom, parted: spring, animations: [] };
}

const shift = (y: number) => `translateY(${y}px)`;

/** How far `parted` has come between `start` and `end`, eased at both. */
function shareOf(parted: number, start: number, end: number) {
  const share = clamp((parted - start) / (end - start), 0, 1);
  return share * share * (3 - 2 * share);
}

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

  /** The zoom on its way, once it is known where everything goes. */
  let running: Zoom | null = null;

  /** The row a day was last opened from, and where on screen it was. */
  let leftAt: { row: MonthRow; top: number } | null = null;

  /*
   * Keeps the page from scrolling beneath the zoom. `touch-action` would too,
   * but changing it has the browser restyle every day of every month, just
   * when the tap should be answered.
   */
  useEventListener(
    () => (stage.value ? monthView.value : null),
    'touchmove',
    (event: TouchEvent) => {
      if (event.cancelable) event.preventDefault();
    },
    { passive: false },
  );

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
    const heading = monthEl && find(monthEl, '[data-month-heading]');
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
    const weekdaysTop = parseFloat(getComputedStyle(weekdays).top) || 0;
    const viewTop = weekdaysTop + weekdays.offsetHeight;
    const clearTop = viewTop + (heading?.offsetHeight ?? 0);
    const viewBottom = window.innerHeight - tabBarHeight();

    const rowTop = pageTop + offsetOf(rowEl);
    const anchor = leftAt && rowIn(months, leftAt.row);
    const scrollLeftAt =
      leftAt && anchor ? pageTop + offsetOf(anchor) - leftAt.top : null;
    const showsRow =
      scrollLeftAt !== null &&
      rowTop - scrollLeftAt >= clearTop - 1 &&
      rowTop + rowEl.offsetHeight - scrollLeftAt <= viewBottom;
    const scrollTop =
      showsRow && scrollLeftAt !== null
        ? scrollLeftAt
        : Math.max(0, pageTop + offsetOf(monthEl) - viewTop);

    const listTop = pageTop - scrollTop;
    return {
      scrollTop,
      listTop,
      aboveBottom: listTop + dates.bottom - listBox.top,
      belowTop: listTop + rowEl.getBoundingClientRect().bottom - listBox.top,
      weekdaysTop,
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
  ): ZoomPart[] {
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
      return [];
    }

    const rise = dates.top - pickerDates.getBoundingClientRect().top;
    const fall = Math.max(
      0,
      window.innerHeight - row.getBoundingClientRect().bottom,
    );
    const weekdaysTop = weekdays.getBoundingClientRect().top;
    const weekdayShift = picker.getBoundingClientRect().top - weekdaysTop;

    const rises = (el: Element): ZoomPart => ({
      el,
      lookAt: (parted) => ({ transform: shift(-rise * parted) }),
    });
    const falls = (el: Element): ZoomPart => ({
      el,
      lookAt: (parted) => ({ transform: shift(fall * parted) }),
    });
    const fades = ({ el, lookAt }: ZoomPart): ZoomPart => ({
      el,
      lookAt: (parted) => ({
        ...lookAt(parted),
        opacity: 1 - shareOf(parted, 0, 0.8),
      }),
    });
    const isOnScreen = (el: Element) => {
      const { top, bottom } = el.getBoundingClientRect();
      return bottom > 0 && top < window.innerHeight;
    };

    const blocks = Array.from(months.querySelectorAll('[data-month-block]'));
    const rowIndex = blocks.indexOf(row);
    const parts: ZoomPart[] = [
      rises(above),
      falls(below),
      ...blocks.flatMap((block, index) => {
        if (!isOnScreen(block)) return [];
        if (index === rowIndex) return [rises(block)];
        return [fades(index < rowIndex ? rises(block) : falls(block))];
      }),
      {
        // Gone before the row's own labels are back in the place of its
        // heading, rather than both showing through each other.
        el: day,
        lookAt: (parted) => {
          const shown = shareOf(parted, 0.2, 0.7);
          return {
            transform: shift(rise * (1 - parted)),
            opacity: shown,
            filter: `blur(${COVERED_DAY_BLUR * (1 - shown)}px)`,
          };
        },
      },
    ];
    // Without anything above the picker, the weekdays already sit on its
    // captions, and neither they nor the clip above them move.
    const shiftsWeekdays = Math.abs(weekdayShift) > 0.5;
    const weekdaysAt = (parted: number): Keyframe =>
      shiftsWeekdays ? { transform: shift(weekdayShift * parted) } : {};
    if (shiftsWeekdays) {
      parts.push(
        { el: weekdays, lookAt: weekdaysAt },
        {
          el: layer,
          lookAt: (parted) => ({
            clipPath: `inset(${weekdaysTop + weekdayShift * parted}px 0 0 0)`,
          }),
        },
      );
    }
    // The day picker has no fade below it until the day is scrolled.
    if (restsScrolled) {
      parts.push({
        el: fade,
        lookAt: (parted) => ({ ...weekdaysAt(parted), opacity: 1 - parted }),
      });
    }
    return parts;
  }

  /**
   * Carries the zoom on to the view it heads `to`, from wherever it is and at
   * the speed it moves. Tells whether it got there, or was turned around.
   */
  async function play(zoom: Zoom, to: ScheduleView) {
    const turned = zoom.animations;
    const time = Number(turned[0]?.currentTime ?? 0);
    const [from, velocity] = zoom.parted.sample(time);
    const target = to === 'day' ? 1 : 0;
    zoom.parted.launch(from, velocity, target, 0);
    const { duration, steps } = springSteps(
      ZOOM,
      { from, to: target, velocity },
      { restDistance: ZOOM_REST, stepMs: ZOOM_STEP_MS },
    );

    // Sampled rather than eased, as not every browser plays a spring's easing,
    // and held at the end until the views have swapped.
    const animations = zoom.parts.map(({ el, lookAt }) =>
      el.animate(steps.map(lookAt), { duration, fill: 'both' }),
    );
    zoom.animations = animations;
    if (turned.length) {
      turned.forEach((animation) => animation.cancel());
    } else {
      // Holds still while the view coming in paints for the first time, so
      // the opening frames are never dropped into a visible jump.
      animations.forEach((animation) => animation.pause());
      await nextFrame();
      await nextFrame();
      if (zoom.animations !== animations) return false;
      animations.forEach((animation) => animation.play());
    }
    await allFinished(animations);
    return zoom.animations === animations;
  }

  /** Zooms to a view, then puts the months back into the page or out of sight. */
  async function run(zoom: Zoom, to: ScheduleView) {
    running = zoom;
    if (!(await play(zoom, to))) return;
    running = null;
    stage.value = null;
    await nextTick();
    // Left for another page on the way, the window is that page's now.
    if (to === 'month' && zoom.months.isConnected) {
      scrollKeepingTabBar(() =>
        window.scrollTo({ top: zoom.scrollTop, behavior: 'instant' }),
      );
    }
    zoom.animations.forEach((animation) => animation.cancel());
  }

  /** Turns the zoom on its way around, its row showing `picked` from now on. */
  function turnAround(zoom: Zoom, to: ScheduleView, picked: string | null) {
    view.value = to;
    if (stage.value) stage.value = { ...stage.value, picked, instant: false };
    return run(zoom, to);
  }

  /** While the months still close, only the row they close over opens again. */
  function canOpenDay({ month, monday }: MonthRow) {
    if (view.value === 'day') return false;
    if (!stage.value) return true;
    const row = running?.row;
    return row?.month === month && row.monday === monday;
  }

  /** Opens the day picked in `row` of the months, which part around it. */
  async function openDay(row: MonthRow, date: string) {
    if (!canOpenDay(row)) return;
    if (running) return turnAround(running, 'day', date);

    const months = monthView.value;
    const day = dayView.value;
    const rowEl = months && rowIn(months, row);
    const list = months && find(months, '[data-month-list]');
    const weekdays = months && find(months, '[data-month-weekdays]');
    const dates = rowEl && datesOf(rowEl);
    if (!day || !rowEl || !list || !weekdays || !dates) return;

    const rowBox = rowEl.getBoundingClientRect();
    leftAt = { row, top: rowBox.top };
    const scrollTop = window.scrollY;
    const weekdaysTop = weekdays.getBoundingClientRect().top;
    view.value = 'day';
    if (reducedMotion.value !== 'reduce') {
      stage.value = {
        row,
        listTop: list.getBoundingClientRect().top,
        aboveBottom: dates.bottom,
        belowTop: rowBox.bottom,
        clipTop: weekdaysTop,
        hasFade: scrollTop > 0,
        picked: date,
        instant: false,
      };
    }
    await nextTick();
    // The day opens at its top, with the months lifted out of the page.
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (!stage.value) return;

    const parts = partsOf(months, day, rowEl, scrollTop > 0);
    await run(zoomOf({ row, months, scrollTop, parts }, 0), 'day');
  }

  /** Closes the months over the day shown, which sinks into `row`. */
  async function openMonths(row: MonthRow, date: string) {
    if (view.value === 'month') return;
    if (running) return turnAround(running, 'month', null);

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
    stage.value = {
      ...lifted,
      listTop: 0,
      aboveBottom: 0,
      belowTop: 0,
      clipTop: 0,
      hasFade: false,
    };
    await nextTick();
    const rest = restOf(months, row);
    const rowEl = rowIn(months, row);
    if (!rest || !rowEl) {
      stage.value = null;
      return;
    }
    const hasFade = rest.scrollTop > 0;
    stage.value = {
      ...lifted,
      listTop: rest.listTop,
      aboveBottom: rest.aboveBottom,
      belowTop: rest.belowTop,
      clipTop: rest.weekdaysTop,
      hasFade,
    };
    await nextTick();
    const parts = partsOf(months, day, rowEl, hasFade);

    // The row lets go of the day on the way, as the day picker would.
    stage.value = {
      row,
      listTop: rest.listTop,
      aboveBottom: rest.aboveBottom,
      belowTop: rest.belowTop,
      clipTop: rest.weekdaysTop,
      hasFade,
      picked: null,
      instant: false,
    };
    await nextTick();
    const { scrollTop } = rest;
    await run(zoomOf({ row, months, scrollTop, parts }, 1), 'month');
  }

  return { view, stage, canOpenDay, openDay, openMonths };
}
