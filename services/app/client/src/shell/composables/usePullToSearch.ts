import { transition, useEventListener } from '@vueuse/core';
import { onScopeDispose, ref, watch, type Ref } from 'vue';
import { hasOpenOverlay } from '@/common/composables/useOverlayLayer';
import {
  lockAxis,
  rubberBand,
  SCROLL_EDGE_STIFFNESS,
} from '@/common/utils/gesture';
import { prefersReducedMotion } from '@/common/utils/motion';
import { haptic, prepareHaptic } from '@/common/utils/haptics';
import { useSearchModal } from '@/modules/search/stores/useSearchModal';

/** Finger travel in CSS pixels, independent of how far the web view bounces. */
const PULL_DISTANCE = 200;
const SETTLE_MS = 520;

export function usePullToSearch(
  main: Readonly<Ref<HTMLElement | null>>,
  enabled: () => boolean,
) {
  const search = useSearchModal();
  const distance = ref(0);
  let bounceLimit = 0;
  let settleRun = 0;
  let start: Touch | undefined;
  let phase: 'pending' | 'pulling' | 'armed' = 'pending';

  watch(
    distance,
    (px) => {
      const page = main.value;
      if (page) {
        const offset = rubberBand(px, bounceLimit, SCROLL_EDGE_STIFFNESS);
        page.style.translate = offset > 0 ? `0 ${offset}px` : '';
      }
      if (!search.isVisible && (phase !== 'pending' || search.isPulling)) {
        search.pullProgress = px > 0 ? Math.min(px / PULL_DISTANCE, 1) : null;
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
      !search.isVisible &&
      !hasOpenOverlay()
    );
  }

  function release() {
    if (!start) return;
    start = undefined;
    phase = 'pending';
    if (!distance.value) return;
    const run = ++settleRun;
    void transition(distance, distance.value, 0, {
      duration: SETTLE_MS,
      // Ease away from the release point before slowing to rest.
      easing: [0.25, 0.1, 0.2, 1],
      abort: () => run !== settleRun,
      window,
    });
  }

  function onStart(event: TouchEvent) {
    release();
    if (event.touches.length !== 1 || !canPull(event)) return;
    if (
      event.target instanceof Element &&
      event.target.closest('input, textarea, select, [contenteditable]')
    )
      return;
    start = event.touches[0];
  }

  function onMove(event: TouchEvent) {
    if (!start) return;
    const touch = event.touches[0];
    if (event.touches.length !== 1 || !touch || !canPull(event))
      return release();
    const dy = touch.clientY - start.clientY;
    if (phase === 'pending') {
      const axis = lockAxis(touch.clientX - start.clientX, dy);
      if (!axis) return;
      if (axis === 'x' || dy < 0) return release();
      settleRun++;
      bounceLimit = prefersReducedMotion() ? 0 : window.innerHeight;
      search.mode = 'default';
      phase = 'pulling';
      prepareHaptic('thresholdActivate');
    }

    // Claim only a confirmed downward pull so WebKit doesn't add a second
    // bounce to the resistance we draw ourselves.
    if (event.cancelable) event.preventDefault();
    distance.value = Math.max(0, dy);

    const next = dy >= PULL_DISTANCE ? 'armed' : 'pulling';
    if (next === phase) return;
    phase = next;
    haptic(phase === 'armed' ? 'thresholdActivate' : 'thresholdDeactivate');
  }

  function onEnd(event: TouchEvent) {
    if (phase === 'armed' && event.touches.length === 0 && canPull(event))
      search.open();
    release();
  }

  const passive = { passive: true };
  useEventListener(main, 'touchstart', onStart, passive);
  useEventListener(main, 'touchmove', onMove, { passive: false });
  useEventListener(main, 'touchend', onEnd, passive);
  useEventListener(main, 'touchcancel', release, passive);
}
