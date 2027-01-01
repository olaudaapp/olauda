import { onScopeDispose, ref, watch, type Ref } from 'vue';
import { drawnMatrix, findTouch, rubberBand } from '@/common/utils/gesture';
import {
  GLIDE_EASING,
  prefersReducedMotion,
  TRANSITION_SLACK_MS,
} from '@/common/utils/motion';
import {
  FRAME_RADIUS,
  SNAP_DURATION,
} from '@/modules/tasks/utils/fileViewerMotion';
import { clamp } from '@/common/utils/clamp';

// The image never grows past this many times the size it fits the screen at.
const MAX_ZOOM = 4;
// A pinch past either end of the range follows the fingers at a falling rate,
// as the share of the scale it approaches but never reaches past that end.
const ZOOM_RUBBER_BAND = 0.5;

interface ZoomState {
  scale: number;
  x: number;
  y: number;
}

interface ViewerZoomOptions {
  currentIndex: Ref<number>;
  viewport: { width: Readonly<Ref<number>>; height: Readonly<Ref<number>> };
  /** The element the zoom layer is rendered in. */
  root: () => HTMLElement | undefined;
}

export type PinchEndResult = 'active' | 'pan' | 'ended';

function clampTo(value: number, limit: number) {
  return clamp(value, -limit, limit);
}

// Past either end of the range the scale follows the pinch less and less.
function bandZoom(scale: number) {
  if (scale < 1) return 1 - rubberBand(1 - scale, ZOOM_RUBBER_BAND);
  if (scale > MAX_ZOOM) {
    return MAX_ZOOM * (1 + rubberBand(scale / MAX_ZOOM - 1, ZOOM_RUBBER_BAND));
  }
  return scale;
}

/**
 * Pinch to zoom. The zoom sits on a layer of its own between the slide and the
 * frame, so the open and close animations keep the frame to themselves. Styles
 * are written straight to the zoom layer and its frame's border radius so
 * pinching and panning never re-render the viewer, and the corners stay in
 * lockstep during snap-back transitions.
 */
export function useFileViewerZoom(options: ViewerZoomOptions) {
  const { currentIndex, viewport } = options;

  const zoomedIndex = ref<number | null>(null);
  const isZoomed = ref(false);

  let scale = 1;
  let x = 0;
  let y = 0;
  let animating = false;
  let cachedContentSize: { w: number; h: number } | null = null;
  let transitionTimer: ReturnType<typeof setTimeout> | null = null;
  let onTransitionEnd: ((event: TransitionEvent) => void) | null = null;

  function layer() {
    if (zoomedIndex.value === null) return null;
    return (
      options
        .root()
        ?.querySelector<HTMLElement>(
          `[data-viewer-slide="${zoomedIndex.value}"]`,
        ) ?? null
    );
  }

  function frameOf(el: HTMLElement | null) {
    const child = el?.firstElementChild;
    return child instanceof HTMLElement &&
      child.hasAttribute('data-viewer-frame')
      ? child
      : null;
  }

  function syncIsZoomed() {
    isZoomed.value = zoomedIndex.value === currentIndex.value && scale > 1;
  }

  function apply(duration: number | null) {
    const el = layer();
    if (!el) return;

    const atRest = scale === 1 && x === 0 && y === 0;
    const ease =
      duration !== null && duration > 0
        ? `${duration}ms ${GLIDE_EASING}`
        : null;

    el.style.transition = ease ? `transform ${ease}` : 'none';
    el.style.transform = atRest
      ? ''
      : `translate3d(${x}px, ${y}px, 0) scale(${scale})`;

    // Counter-scale the frame's corners in lockstep with the zoom layer so
    // they neither thicken while zoomed nor snap on the first frame of a
    // snap-back transition.
    const frame = frameOf(el);
    if (frame) {
      frame.style.transition = ease ? `border-radius ${ease}` : 'none';
      frame.style.borderRadius = scale !== 1 ? `${FRAME_RADIUS / scale}px` : '';
    }
  }

  function clearStyles() {
    const el = layer();
    if (!el) return;
    el.style.transition = '';
    el.style.transform = '';
    const frame = frameOf(el);
    if (frame) {
      frame.style.transition = '';
      frame.style.borderRadius = '';
    }
  }

  function clearTransition() {
    if (transitionTimer) clearTimeout(transitionTimer);
    transitionTimer = null;
    if (onTransitionEnd) {
      layer()?.removeEventListener('transitionend', onTransitionEnd);
      onTransitionEnd = null;
    }
  }

  function reset() {
    clearTransition();
    clearStyles();
    animating = false;
    cachedContentSize = null;
    zoomedIndex.value = null;
    scale = 1;
    x = 0;
    y = 0;
    isZoomed.value = false;
  }

  /** Puts the zoom on the current image, dropping one left on another. */
  function claim() {
    if (zoomedIndex.value !== currentIndex.value) reset();
    zoomedIndex.value = currentIndex.value;
    cacheContentSize();
  }

  function cacheContentSize() {
    const content = layer()?.firstElementChild as HTMLElement | null;
    cachedContentSize = content
      ? { w: content.offsetWidth, h: content.offsetHeight }
      : null;
  }

  // How far off centre the image can sit at a scale before an edge of it comes
  // away from the edge of the viewport. Read once per gesture and cached so
  // panning never forces layout on every touchmove.
  function panLimits(at: number) {
    if (!cachedContentSize) cacheContentSize();
    if (!cachedContentSize) return { x: 0, y: 0 };

    return {
      x: Math.max(0, (cachedContentSize.w * at - viewport.width.value) / 2),
      y: Math.max(0, (cachedContentSize.h * at - viewport.height.value) / 2),
    };
  }

  // The nearest state inside the limits: the scale brought back into range
  // around `focus`, which stays where it is on screen, and the image moved no
  // further than its edges allow at that scale.
  function nearestValid(state: ZoomState, focusX = 0, focusY = 0): ZoomState {
    const target = clamp(state.scale, 1, MAX_ZOOM);
    if (target === 1) return { scale: 1, x: 0, y: 0 };

    const ratio = target / state.scale;
    const limits = panLimits(target);
    return {
      scale: target,
      x: clampTo(focusX - ratio * (focusX - state.x), limits.x),
      y: clampTo(focusY - ratio * (focusY - state.y), limits.y),
    };
  }

  function finishTransition() {
    clearTransition();
    animating = false;
    if (scale === 1 && x === 0 && y === 0) {
      reset();
      return;
    }
    apply(null);
  }

  function animateTo(target: ZoomState, duration: number) {
    clearTransition();
    if (target.scale === scale && target.x === x && target.y === y) {
      finishTransition();
      return;
    }

    scale = target.scale;
    x = target.x;
    y = target.y;
    syncIsZoomed();

    if (prefersReducedMotion()) {
      finishTransition();
      return;
    }

    animating = true;
    apply(duration);

    const el = layer();
    if (el) {
      onTransitionEnd = (event: TransitionEvent) => {
        if (event.target === el && event.propertyName === 'transform') {
          finishTransition();
        }
      };
      el.addEventListener('transitionend', onTransitionEnd);
    }
    transitionTimer = setTimeout(
      finishTransition,
      duration + TRANSITION_SLACK_MS,
    );
  }

  /** Back into range from wherever a gesture left it, `momentum` carried on. */
  function settle(duration = SNAP_DURATION, momentum = { x: 0, y: 0 }) {
    if (zoomedIndex.value !== currentIndex.value) return;
    const state = {
      scale,
      x: x + momentum.x,
      y: y + momentum.y,
    };
    animateTo(nearestValid(state), duration);
  }

  /** Updates the pan offset during a drag without touching Vue reactivity. */
  function setPosition(nextX: number, nextY: number) {
    x = nextX;
    y = nextY;
    apply(null);
  }

  // The same handover as for the track: a zoom still easing into place is
  // picked up where it is drawn, not where it is heading.
  function takeOver() {
    if (!animating) {
      if (isZoomed.value) cacheContentSize();
      return;
    }

    const el = layer();
    if (el) {
      const matrix = drawnMatrix(el);
      scale = matrix.a || 1;
      x = matrix.e;
      y = matrix.f;
    }

    clearTransition();
    animating = false;
    syncIsZoomed();
    cacheContentSize();
    apply(null);
  }

  // Pinch ------------------------------------------------------------------

  const pinch = {
    active: false,
    ids: [0, 0] as [number, number],
    startDistance: 1,
    start: { scale: 1, x: 0, y: 0 },
    // Relative to the viewport centre, like the zoom itself.
    startFocus: { x: 0, y: 0 },
    focus: { x: 0, y: 0 },
  };

  function focusOf(first: Touch, second: Touch) {
    return {
      x: (first.clientX + second.clientX) / 2 - viewport.width.value / 2,
      y: (first.clientY + second.clientY) / 2 - viewport.height.value / 2,
    };
  }

  /** Starts a pinch with the first two touches; false when there is none to start. */
  function startPinch(touches: TouchList) {
    const [first, second] = [touches[0], touches[1]];
    if (pinch.active || !first || !second) return false;

    const distance = Math.hypot(
      second.clientX - first.clientX,
      second.clientY - first.clientY,
    );
    if (!distance) return false;

    takeOver();
    claim();

    pinch.active = true;
    pinch.ids = [first.identifier, second.identifier];
    pinch.startDistance = distance;
    pinch.start = { scale, x, y };
    pinch.startFocus = focusOf(first, second);
    pinch.focus = pinch.startFocus;
    return true;
  }

  function pinchTouches(touches: TouchList) {
    const first = findTouch(touches, pinch.ids[0]);
    const second = findTouch(touches, pinch.ids[1]);
    return first && second ? ([first, second] as const) : null;
  }

  // The point of the image that was between the fingers when the pinch started
  // stays between them, so the image scales around the fingers and follows them
  // when they move together.
  function movePinch(event: TouchEvent) {
    const touches = pinchTouches(event.touches);
    if (!touches) return;
    if (event.cancelable) event.preventDefault();

    const [first, second] = touches;
    const distance = Math.hypot(
      second.clientX - first.clientX,
      second.clientY - first.clientY,
    );
    const next = bandZoom((pinch.start.scale * distance) / pinch.startDistance);
    const ratio = next / pinch.start.scale;

    pinch.focus = focusOf(first, second);
    scale = next;
    x = pinch.focus.x - ratio * (pinch.startFocus.x - pinch.start.x);
    y = pinch.focus.y - ratio * (pinch.startFocus.y - pinch.start.y);
    syncIsZoomed();
    apply(null);
  }

  // When one finger lifts while zoomed within bounds, hand off to a 1-finger
  // pan so zooming and panning flow as one gesture; otherwise snap into range.
  function endPinch(event: TouchEvent): PinchEndResult {
    if (pinchTouches(event.touches)) return 'active';

    pinch.active = false;
    if (event.touches.length === 1 && scale > 1 && scale <= MAX_ZOOM) {
      syncIsZoomed();
      return 'pan';
    }

    const state = { scale, x, y };
    animateTo(nearestValid(state, pinch.focus.x, pinch.focus.y), SNAP_DURATION);
    return 'ended';
  }

  function cancelPinch() {
    pinch.active = false;
  }

  watch([viewport.width, viewport.height], () => {
    cachedContentSize = null;
  });

  watch(currentIndex, syncIsZoomed);

  onScopeDispose(clearTransition);

  return {
    zoomedIndex,
    isZoomed,
    currentScale: () => scale,
    position: () => ({ x, y }),
    isPinching: () => pinch.active,
    reset,
    panLimits,
    setPosition,
    settle,
    takeOver,
    startPinch,
    movePinch,
    endPinch,
    cancelPinch,
  };
}

export type FileViewerZoom = ReturnType<typeof useFileViewerZoom>;
