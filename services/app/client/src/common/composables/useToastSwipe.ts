import { onScopeDispose, ref, type Ref } from 'vue';
import { useEventListener } from '@vueuse/core';
import { haptic, prepareHaptic } from '@/common/utils/haptics';
import {
  FLICK_VELOCITY,
  PULL_AGAINST_RESISTANCE,
  SNAP_BACK_MS,
  VelocityTracker,
  drawnMatrix,
  lockAxis,
} from '@/common/utils/gesture';
import {
  GLIDE_EASING,
  SETTLE_EASING,
  glideDuration,
} from '@/common/utils/motion';

/** The share of the toast's width a slow swipe must cover to dismiss it. */
const COMMIT_FRACTION = 0.35;
/** The shortest flick that still counts as one, rather than as a tap that moved. */
const FLICK_MIN_DISTANCE = 12;
const FLY_OUT_MS = { min: 160, max: 320 };

export interface SwipeableToast {
  id: number;
  /**
   * What the finger moves. Its inline style belongs to the swipe alone, so
   * nothing that renders it may bind `style`.
   */
  el: HTMLElement;
}

export interface ToastSwipeOptions {
  /** The toast a press on `target` may swipe away, or null if there is none. */
  toastAt: (target: EventTarget | null) => SwipeableToast | null;
  /**
   * Runs as soon as a swipe commits, so the rest of the stack closes up while
   * the toast is still on its way out.
   */
  onSwipedAway: (id: number) => void;
}

const drawnOffset = (pull: number) =>
  pull < 0 ? pull : pull * PULL_AGAINST_RESISTANCE;

const pullOf = (offset: number) =>
  offset < 0 ? offset : offset / PULL_AGAINST_RESISTANCE;

/** Moves `el` to `offset`, at once or eased by `motion`. */
function draw(el: HTMLElement, offset: number, motion?: string) {
  el.style.transition = motion ? `transform ${motion}` : 'none';
  el.style.transform = `translate3d(${offset}px, 0, 0)`;
}

function putBack(el: HTMLElement) {
  el.style.transition = '';
  el.style.transform = '';
  el.style.willChange = '';
}

/**
 * Touch only: a mouse has the close button. A toast follows the finger to the
 * left and only hints at a pull to the right. Let go far enough out, or
 * flicked left, it leaves the screen that way; otherwise it springs back.
 * One toast moves at a time, so the whole stack shares one gesture.
 *
 * The finger moves the toast directly, past the renderer: a move costs one
 * style write, whatever else is on screen.
 */
export function useToastSwipe(
  area: Readonly<Ref<HTMLElement | null>>,
  options: ToastSwipeOptions,
) {
  const isDragging = ref(false);

  /** The toast under the finger, from the press on. */
  let pressed: SwipeableToast | null = null;
  /** The toast away from its place: under the finger, or springing back. */
  let moved: SwipeableToast | null = null;
  let pointerId: number | null = null;
  let startX = 0;
  let startY = 0;
  let pullAtStart = 0;
  let offset = 0;
  let width = 0;
  let isArmed = false;
  let swallowClick = false;
  let settleTimeout: ReturnType<typeof setTimeout> | undefined;
  const tracker = new VelocityTracker();

  function settle() {
    clearTimeout(settleTimeout);
    if (moved) putBack(moved.el);
    moved = null;
    offset = 0;
  }

  function snapBack(toast: SwipeableToast) {
    clearTimeout(settleTimeout);
    offset = 0;
    draw(toast.el, 0, `${SNAP_BACK_MS}ms ${SETTLE_EASING}`);
    settleTimeout = setTimeout(settle, SNAP_BACK_MS);
  }

  function flyOut(toast: SwipeableToast, speed: number) {
    clearTimeout(settleTimeout);
    // Until its right edge has passed the left edge of the screen.
    const distance = Math.max(0, toast.el.getBoundingClientRect().right);
    const duration = glideDuration(distance, speed, FLY_OUT_MS);
    draw(toast.el, offset - distance, `${duration}ms ${GLIDE_EASING}`);
    // It keeps flying while it leaves; its element is not put back, it goes.
    moved = null;
    offset = 0;
    options.onSwipedAway(toast.id);
  }

  function release(time: number, cancelled: boolean) {
    const velocity = tracker.velocity(time);
    tracker.reset();
    const toast = moved;
    if (!toast) return;

    const isFlickAway =
      velocity <= -FLICK_VELOCITY && offset <= -FLICK_MIN_DISTANCE;
    if (!cancelled && (isFlickAway || isArmed)) {
      flyOut(toast, Math.max(0, -velocity));
    } else {
      snapBack(toast);
    }
  }

  function endGesture(e: PointerEvent, cancelled: boolean) {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    pressed = null;
    if (!isDragging.value) return;
    isDragging.value = false;
    release(e.timeStamp, cancelled);
  }

  function startDragging(toast: SwipeableToast, e: PointerEvent) {
    clearTimeout(settleTimeout);
    moved = toast;
    isDragging.value = true;
    isArmed = false;
    swallowClick = true;
    prepareHaptic('thresholdActivate');
    toast.el.style.willChange = 'transform';
    try {
      // Keeps the toast following a finger that strays off it.
      area.value?.setPointerCapture(e.pointerId);
    } catch {
      // The pointer is already gone; its pointerup or cancel still ends the drag.
    }
  }

  function dragTo(pull: number, time: number) {
    if (!moved) return;
    offset = drawnOffset(pull);
    draw(moved.el, offset);
    tracker.record(time, offset);

    const armed = width > 0 && offset <= -width * COMMIT_FRACTION;
    if (armed === isArmed) return;
    isArmed = armed;
    haptic(armed ? 'thresholdActivate' : 'thresholdDeactivate');
  }

  useEventListener(area, 'pointerdown', (e: PointerEvent) => {
    // A swipe that ended without a click must not cost the next press its own.
    swallowClick = false;
    if (e.pointerType !== 'touch' || !e.isPrimary) return;
    const toast = options.toastAt(e.target);
    if (!toast) return;

    const isCaughtSettling = moved?.id === toast.id;
    // Picks the toast up where it is drawn, not where it was heading.
    const caughtAt = isCaughtSettling ? drawnMatrix(toast.el).m41 : 0;
    if (!isCaughtSettling) settle();

    pressed = toast;
    pointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    pullAtStart = pullOf(caughtAt);
    width = toast.el.offsetWidth;
    tracker.reset();

    if (isCaughtSettling) {
      startDragging(toast, e);
      dragTo(pullAtStart, e.timeStamp);
    }
  });

  useEventListener(area, 'pointermove', (e: PointerEvent) => {
    if (e.pointerId !== pointerId || !pressed) return;
    const dx = e.clientX - startX;

    if (!isDragging.value) {
      const axis = lockAxis(dx, e.clientY - startY);
      if (!axis) return;
      if (axis === 'y') {
        pointerId = null;
        pressed = null;
        return;
      }
      startDragging(pressed, e);
    }

    dragTo(pullAtStart + dx, e.timeStamp);
  });

  useEventListener(area, 'pointerup', (e: PointerEvent) =>
    endGesture(e, false),
  );
  // A cancel is the browser taking the pointer back, not the finger letting
  // go, so it never throws the toast away however far it was pulled.
  useEventListener(area, 'pointercancel', (e: PointerEvent) =>
    endGesture(e, true),
  );

  // `touch-action: pan-y` alone still lets some mobile browsers scroll the
  // page along with the finger's vertical drift during a horizontal swipe.
  useEventListener(
    area,
    'touchmove',
    (e: TouchEvent) => {
      if (isDragging.value && e.cancelable) e.preventDefault();
    },
    { passive: false },
  );

  // The click that ends a swipe must not reach the close button.
  useEventListener(
    area,
    'click',
    (e: MouseEvent) => {
      if (!swallowClick) return;
      swallowClick = false;
      e.preventDefault();
      e.stopPropagation();
    },
    { capture: true },
  );

  onScopeDispose(settle);

  return { isDragging };
}
