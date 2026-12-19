import { transition, useEventListener } from '@vueuse/core';
import { onScopeDispose, shallowRef, watch, type Ref } from 'vue';
import { hasOpenOverlay } from '@/common/composables/useOverlayLayer';
import {
  lockAxis,
  rubberBand,
  SCROLL_EDGE_STIFFNESS,
  VelocityTracker,
} from '@/common/utils/gesture';
import { prefersReducedMotion } from '@/common/utils/motion';
import { haptic, prepareHaptic } from '@/common/utils/haptics';
import { useSearchModal } from '@/modules/search/stores/useSearchModal';

/** Finger travel in CSS pixels, independent of how far the web view bounces. */
const PULL_DISTANCE = 200;
const SETTLE_MS = 440;

export function usePullToSearch(
  main: Readonly<Ref<HTMLElement | null>>,
  enabled: () => boolean,
) {
  const search = useSearchModal();
  // During dismissal the page may already be at rest while the bar is
  // still halfway open. A new drag takes each from its own position.
  const distance = shallowRef<[page: number, reveal: number]>([0, 0]);
  const speed = new VelocityTracker();
  let pageStart = 0;
  let revealStart = 0;
  let bounceLimit = 0;
  let settleRun = 0;
  let start: Touch | undefined;
  let phase: 'pending' | 'pulling' | 'armed' = 'pending';

  watch(
    distance,
    ([travel, reveal]) => {
      const page = main.value;
      if (page) {
        const offset = rubberBand(travel, bounceLimit, SCROLL_EDGE_STIFFNESS);
        page.style.translate = offset > 0 ? `0 ${offset}px` : '';
      }
      if (!search.isVisible && (phase !== 'pending' || search.isPulling)) {
        search.pullProgress =
          reveal > 0 ? Math.min(reveal / PULL_DISTANCE, 1) : null;
      }
    },
    { flush: 'sync' },
  );

  onScopeDispose(() => {
    settleRun++;
    search.pullProgress = null;
    if (main.value) main.value.style.translate = '';
  });

  function canPull(event: TouchEvent) {
    return (
      !event.defaultPrevented &&
      window.scrollY <= 0 &&
      enabled() &&
      !search.isOpen &&
      !hasOpenOverlay()
    );
  }

  function release(event: TouchEvent) {
    if (!start) return;
    start = undefined;
    if (phase === 'pending') return;
    phase = 'pending';
    const remaining = Math.max(...distance.value);
    if (!remaining) return;
    const run = ++settleRun;
    if (!bounceLimit) {
      distance.value = [0, 0];
      return;
    }
    // Match an upward release with the initial slope of the return curve.
    // A held or downward pull turns around gently from rest.
    const returning = Math.max(0, -speed.velocity(event.timeStamp));
    const controlY = Math.min(1, (0.26 * returning * SETTLE_MS) / remaining);
    void transition(distance, distance.value, [0, 0], {
      duration: SETTLE_MS,
      easing: [0.26, controlY, 0.22, 1],
      abort: () => run !== settleRun,
      window,
    });
  }

  function onStart(event: TouchEvent) {
    release(event);
    if (event.touches.length !== 1 || !canPull(event)) return;
    if (
      event.target instanceof Element &&
      event.target.closest('input, textarea, select, [contenteditable]')
    )
      return;
    start = event.touches[0];
    speed.reset();
    if (start) speed.record(event.timeStamp, start.clientY);
  }

  function pickUpReveal() {
    if (search.isPulling) return distance.value[1];
    if (!search.isVisible) return 0;
    // Only a new drag during dismissal needs to sample a timed frame.
    const overlay = document.querySelector('[data-search-overlay]');
    const progress = overlay
      ? Number(getComputedStyle(overlay).getPropertyValue('--search-reveal'))
      : 0;
    search.onHidden();
    return progress * PULL_DISTANCE;
  }

  function onMove(event: TouchEvent) {
    if (!start) return;
    const touch = event.touches[0];
    if (event.touches.length !== 1 || !touch || !canPull(event))
      return release(event);
    const dy = touch.clientY - start.clientY;
    if (phase === 'pending') {
      const axis = lockAxis(touch.clientX - start.clientX, dy);
      if (!axis) return;
      if (axis === 'x' || dy < 0) return release(event);
      settleRun++;
      pageStart = distance.value[0];
      revealStart = pickUpReveal();
      bounceLimit = prefersReducedMotion() ? 0 : window.innerHeight;
      search.mode = 'default';
      phase = 'pulling';
      prepareHaptic('thresholdActivate');
    }

    // Claim only a confirmed downward pull so WebKit doesn't add a second
    // bounce to the resistance we draw ourselves.
    if (event.cancelable) event.preventDefault();
    speed.record(event.timeStamp, touch.clientY);
    const reveal = Math.max(0, revealStart + dy);
    distance.value = [Math.max(0, pageStart + dy), reveal];

    const next = reveal >= PULL_DISTANCE ? 'armed' : 'pulling';
    if (next === phase) return;
    phase = next;
    haptic(phase === 'armed' ? 'thresholdActivate' : 'thresholdDeactivate');
  }

  function onEnd(event: TouchEvent) {
    if (phase === 'armed' && event.touches.length === 0 && canPull(event))
      search.open();
    release(event);
  }

  const passive = { passive: true };
  useEventListener(main, 'touchstart', onStart, passive);
  useEventListener(main, 'touchmove', onMove, { passive: false });
  useEventListener(main, 'touchend', onEnd, passive);
  useEventListener(main, 'touchcancel', release, passive);
}
