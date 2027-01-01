import {
  computed,
  nextTick,
  onScopeDispose,
  ref,
  watch,
  type CSSProperties,
  type Ref,
} from 'vue';
import { drawnMatrix, EDGE_RESISTANCE } from '@/common/utils/gesture';
import {
  GLIDE_EASING,
  prefersReducedMotion,
  TRANSITION_SLACK_MS,
} from '@/common/utils/motion';
import {
  SLIDE_DURATION,
  SNAP_DURATION,
} from '@/modules/tasks/utils/fileViewerMotion';

// The gap between two images on the slide track, on top of the padding each of
// them already keeps to the viewport edge.
const SLIDE_GAP = 16;

interface ViewerTrackOptions {
  currentIndex: Ref<number>;
  count: () => number;
  viewportWidth: Readonly<Ref<number>>;
  /** Whether only the current slide belongs on screen, as while it is swiped away. */
  hidesNeighbours: () => boolean;
  /** Once a slide has played out, or at once when it does not animate. */
  onSettled: () => void;
  /** As soon as the page turns, before the slide has played out. */
  onTurn: () => void;
}

/**
 * Every mounted image sits at its own index on one long horizontal track, and
 * the track is what moves: a drag offsets it by the finger, a page turn
 * animates it to the next stop. The track's transform is written straight to
 * its style so following the finger never re-renders the slides.
 */
export function useFileViewerTrack(options: ViewerTrackOptions) {
  const { currentIndex, viewportWidth } = options;

  const trackRef = ref<HTMLElement | null>(null);
  // The index the track is still travelling away from. It stays mounted so it
  // does not vanish out of the middle of its own slide.
  const travellingFrom = ref<number | null>(null);

  let dragOffset = 0;
  let animating = false;
  let settleTimer: ReturnType<typeof setTimeout> | null = null;
  let onTransitionEnd: ((event: TransitionEvent) => void) | null = null;

  const hasNext = computed(() => currentIndex.value < options.count() - 1);
  const hasPrev = computed(() => currentIndex.value > 0);

  // One image per viewport width, plus the gap between two of them.
  const pageStep = computed(() => viewportWidth.value + SLIDE_GAP);

  const slides = computed(() => {
    const total = options.count();
    if (total <= 0) return [];
    const from = travellingFrom.value ?? currentIndex.value;
    const first = Math.max(0, Math.min(from, currentIndex.value) - 1);
    const last = Math.min(total - 1, Math.max(from, currentIndex.value) + 1);

    const indices: number[] = [];
    for (let index = first; index <= last; index++) indices.push(index);
    return indices;
  });

  function applyTrack(transition: string | null) {
    const el = trackRef.value;
    if (!el) return;
    el.style.willChange = animating || dragOffset !== 0 ? 'transform' : '';
    el.style.transition = transition ?? 'none';
    el.style.transform = `translate3d(${dragOffset - currentIndex.value * pageStep.value}px, 0, 0)`;
  }

  function slideStyle(index: number): CSSProperties {
    return {
      transform: `translate3d(${index * pageStep.value}px, 0, 0)`,
      // The stage shrinks and leans as it is swiped away, which brings the
      // images parked beside the current one back into the viewport.
      visibility:
        options.hidesNeighbours() && index !== currentIndex.value
          ? 'hidden'
          : undefined,
    };
  }

  function clearSettle() {
    if (settleTimer) clearTimeout(settleTimer);
    settleTimer = null;
    if (onTransitionEnd) {
      trackRef.value?.removeEventListener('transitionend', onTransitionEnd);
      onTransitionEnd = null;
    }
  }

  function finishSettle() {
    clearSettle();
    animating = false;
    travellingFrom.value = null;
    applyTrack(null);
    options.onSettled();
  }

  // Drops the transition as soon as it ends, with a fallback timer in case
  // `transitionend` is skipped while the tab is hidden or interrupted.
  function settle(duration: number) {
    clearSettle();
    if (duration <= 0) {
      finishSettle();
      return;
    }

    animating = true;
    const el = trackRef.value;
    if (el) {
      onTransitionEnd = (event: TransitionEvent) => {
        if (event.target === el && event.propertyName === 'transform') {
          finishSettle();
        }
      };
      el.addEventListener('transitionend', onTransitionEnd);
    }
    settleTimer = setTimeout(finishSettle, duration + TRANSITION_SLACK_MS);
  }

  /**
   * Takes the track over where it is drawn, which during a slide is somewhere
   * between two stops, so grabbing a moving track picks it up rather than
   * snapping it. Returns that offset.
   */
  function grab() {
    const el = trackRef.value;
    const offset =
      el && (animating || dragOffset !== 0)
        ? drawnMatrix(el).m41 + currentIndex.value * pageStep.value
        : dragOffset;
    clearSettle();
    animating = false;
    dragOffset = offset;
    applyTrack(null);
    return offset;
  }

  /** Follows a drag to `offset`, giving way past the first or last image. */
  function drag(offset: number) {
    const pulling = offset > 0 ? !hasPrev.value : !hasNext.value;
    dragOffset = pulling ? offset * EDGE_RESISTANCE : offset;
    applyTrack(null);
  }

  /** Sets the drag offset directly without applying edge resistance. */
  function setOffset(offset: number) {
    dragOffset = offset;
    applyTrack(null);
  }

  function slideTo(index: number, duration = SLIDE_DURATION) {
    if (index === currentIndex.value || index < 0) return;
    if (index > options.count() - 1) return;

    clearSettle();
    const animate = !prefersReducedMotion();
    if (animate) {
      travellingFrom.value = currentIndex.value;
      animating = true;
    } else {
      travellingFrom.value = null;
      animating = false;
    }

    dragOffset = 0;
    currentIndex.value = index;
    applyTrack(animate ? `transform ${duration}ms ${GLIDE_EASING}` : null);

    if (animate) settle(duration);
    else options.onSettled();
    void nextTick(options.onTurn);
  }

  function next() {
    if (hasNext.value) slideTo(currentIndex.value + 1);
  }

  function prev() {
    if (hasPrev.value) slideTo(currentIndex.value - 1);
  }

  /** Back to the stop it left, for a drag that did not turn the page. */
  function snapBack() {
    if (dragOffset === 0) {
      finishSettle();
      return;
    }

    const animate = !prefersReducedMotion();
    dragOffset = 0;
    animating = animate;
    applyTrack(animate ? `transform ${SNAP_DURATION}ms ${GLIDE_EASING}` : null);
    if (animate) settle(SNAP_DURATION);
    else finishSettle();
  }

  function reset() {
    clearSettle();
    dragOffset = 0;
    animating = false;
    travellingFrom.value = null;
    applyTrack(null);
  }

  // Align the track synchronously on mount so the open transition measures the
  // initial slide in place even when `initialIndex > 0`.
  watch(
    trackRef,
    (el) => {
      if (el) applyTrack(null);
    },
    { flush: 'sync' },
  );

  // Re-align after viewport resizes once Vue has updated `slideStyle`.
  watch(
    viewportWidth,
    () => {
      if (!trackRef.value) return;
      if (animating) finishSettle();
      else applyTrack(null);
    },
    { flush: 'post' },
  );

  onScopeDispose(clearSettle);

  return {
    trackRef,
    offset: () => dragOffset,
    hasNext,
    hasPrev,
    pageStep,
    slides,
    slideStyle,
    settle,
    grab,
    drag,
    setOffset,
    slideTo,
    next,
    prev,
    snapBack,
    reset,
  };
}

export type FileViewerTrack = ReturnType<typeof useFileViewerTrack>;
