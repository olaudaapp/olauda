import { useEventListener } from '@vueuse/core';
import type { Ref } from 'vue';
import { hasOpenOverlay } from '@/common/composables/useOverlayLayer';
import { lockAxis } from '@/common/utils/gesture';
import { haptic, prepareHaptic } from '@/common/utils/haptics';
import { useSearchModal } from '@/modules/search/stores/useSearchModal';

/** Finger travel in CSS pixels, independent of how far the web view bounces. */
const PULL_DISTANCE = 80;

export function usePullToSearch(
  main: Readonly<Ref<HTMLElement | null>>,
  enabled: () => boolean,
) {
  const search = useSearchModal();
  let start: Touch | undefined;
  let phase: 'pending' | 'pulling' | 'armed' = 'pending';

  function canPull(event: TouchEvent) {
    return (
      !event.defaultPrevented &&
      window.scrollY <= 0 &&
      enabled() &&
      !search.isVisible &&
      !hasOpenOverlay()
    );
  }

  function cancel() {
    start = undefined;
    phase = 'pending';
  }

  function onStart(event: TouchEvent) {
    cancel();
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
      return cancel();
    const dy = touch.clientY - start.clientY;
    if (phase === 'pending') {
      const axis = lockAxis(touch.clientX - start.clientX, dy);
      if (!axis) return;
      if (axis === 'x' || dy < 0) return cancel();
      phase = 'pulling';
      prepareHaptic('thresholdActivate');
    }

    const next = dy >= PULL_DISTANCE ? 'armed' : 'pulling';
    if (next === phase) return;
    phase = next;
    haptic(phase === 'armed' ? 'thresholdActivate' : 'thresholdDeactivate');
  }

  function onEnd(event: TouchEvent) {
    if (phase === 'armed' && event.touches.length === 0 && canPull(event))
      search.open();
    cancel();
  }

  // Observe the web view's own scroll, including the bounce at the top on iOS.
  const passive = { passive: true };
  useEventListener(main, 'touchstart', onStart, passive);
  useEventListener(main, 'touchmove', onMove, passive);
  useEventListener(main, 'touchend', onEnd, passive);
  useEventListener(main, 'touchcancel', cancel, passive);
}
