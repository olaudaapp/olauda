import { onScopeDispose, readonly, ref, watch, type Ref } from 'vue';
import { clamp } from '@/common/utils/clamp';
import { prefersReducedMotion } from '@/common/utils/motion';
import { Spring, type SpringConfig } from '@/common/utils/spring';

/**
 * Opening and closing. Quick off the mark and critically damped, so the page
 * beside it, which gives way to every pixel of it, never swings back.
 */
const SLIDE: SpringConfig = { response: 0.38, dampingRatio: 1 };
/** Below a tenth of a pixel of the sidebar's way. */
const SLIDE_REST = 0.0005;

/** Coming and going take as long as a dialog's, in ms. */
const FADE_IN_MS = 250;
const FADE_OUT_MS = 150;

/**
 * How far something shows, from 0 to 1, changing evenly over time whatever the
 * spring beside it does, and turning around from wherever it is.
 */
class Fade {
  private from: number;
  private target: number;
  private start = 0;

  constructor(shown: boolean) {
    this.from = this.target = shown ? 1 : 0;
  }

  at(time: number) {
    const rising = this.target > this.from;
    const way = (time - this.start) / (rising ? FADE_IN_MS : FADE_OUT_MS);
    return rising
      ? clamp(this.from + way, this.from, this.target)
      : clamp(this.from - way, this.target, this.from);
  }

  head(shown: boolean, time: number) {
    this.from = this.at(time);
    this.target = shown ? 1 : 0;
    this.start = time;
  }

  jump(shown: boolean) {
    this.from = this.target = shown ? 1 : 0;
  }

  isMoving(time: number) {
    return this.at(time) !== this.target;
  }
}

/**
 * Opens and closes the sidebar. `--sidebar-open`, from 0 to 1, is what its
 * widths follow, on a spring; `--sidebar-fade` and `--sidebar-rail-fade` are how
 * far the labels show and what only the rail has (`sidebar-*` in style.css). A
 * toggle halfway turns all of it around where it is, the width at the speed it
 * has, instead of starting a new motion.
 *
 * `moving` tells whether it is on its way.
 */
export function useSidebarMotion(
  root: Readonly<Ref<HTMLElement | null>>,
  expanded: Readonly<Ref<boolean>>,
) {
  const slide = new Spring(SLIDE, SLIDE_REST);
  slide.jump(expanded.value ? 1 : 0);
  const labels = new Fade(expanded.value);
  const rail = new Fade(!expanded.value);
  const moving = ref(false);
  let frame = 0;

  function paint(open: number, time: number) {
    const style = root.value?.style;
    style?.setProperty('--sidebar-open', open.toFixed(4));
    style?.setProperty('--sidebar-fade', labels.at(time).toFixed(3));
    style?.setProperty('--sidebar-rail-fade', rail.at(time).toFixed(3));
  }

  function step(time: number) {
    const [open, isSliding] = slide.settle(time);
    paint(open, time);
    moving.value = isSliding || labels.isMoving(time) || rail.isMoving(time);
    frame = moving.value ? requestAnimationFrame(step) : 0;
  }

  watch(expanded, (isExpanded) => {
    const now = performance.now();
    if (prefersReducedMotion()) {
      slide.jump(isExpanded ? 1 : 0);
      labels.jump(isExpanded);
      rail.jump(!isExpanded);
    } else {
      slide.retarget(isExpanded ? 1 : 0, now);
      labels.head(isExpanded, now);
      rail.head(!isExpanded, now);
      moving.value = true;
    }
    if (!frame) step(now);
  });

  // Ahead of the first paint, so the sidebar never starts out closed.
  watch(
    root,
    () => {
      const now = performance.now();
      paint(slide.sample(now)[0], now);
    },
    { flush: 'sync' },
  );

  onScopeDispose(() => cancelAnimationFrame(frame));

  return { moving: readonly(moving) };
}
