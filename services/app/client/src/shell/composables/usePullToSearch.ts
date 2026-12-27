import { useEventListener } from '@vueuse/core';
import { onScopeDispose, type Ref } from 'vue';
import { hasOpenOverlay } from '@/common/composables/useOverlayLayer';
import {
  FLICK_VELOCITY,
  lockAxis,
  rubberBand,
  SCROLL_EDGE_STIFFNESS,
  VelocityTracker,
} from '@/common/utils/gesture';
import { prefersReducedMotion } from '@/common/utils/motion';
import { haptic, prepareHaptic } from '@/common/utils/haptics';
import { Spring } from '@/common/utils/spring';
import { useSearchModal } from '@/modules/search/stores/useSearchModal';

/** Finger travel in CSS pixels, independent of how far the web view bounces. */
const PULL_DISTANCE = 200;
/** The shortest flick that opens the search, however fast it is. */
const FLICK_MIN_DISTANCE = 40;
/** How far ahead a flick counts: where the finger would be this much later, in ms. */
const FLICK_REACH_MS = 150;
const SETTLE_SPRING = { response: 0.42, dampingRatio: 1 };
/** Finger travel too short to see once the resistance has shrunk it, in px. */
const SETTLE_REST = 0.5;

export function usePullToSearch(
  main: Readonly<Ref<HTMLElement | null>>,
  enabled: () => boolean,
) {
  const search = useSearchModal();
  // Both in finger travel. During dismissal the page may already be at rest
  // while the bar is still halfway open. A new drag takes each from its own
  // position.
  let page = 0;
  let reveal = 0;
  const pageSpring = new Spring(SETTLE_SPRING, SETTLE_REST);
  const revealSpring = new Spring(SETTLE_SPRING, SETTLE_REST);
  const speed = new VelocityTracker();
  let pageStart = 0;
  let revealStart = 0;
  let bounceLimit = 0;
  let settleFrame = 0;
  let start: Touch | undefined;
  let phase: 'pending' | 'pulling' | 'armed' = 'pending';

  const resisted = (travel: number) =>
    rubberBand(travel, bounceLimit, SCROLL_EDGE_STIFFNESS);

  function movePage(travel: number) {
    page = Math.max(0, travel);
    const offset = resisted(page);
    if (main.value) main.value.style.translate = offset ? `0 ${offset}px` : '';
  }

  /** Past the threshold the search moves on with the page behind it. */
  function moveReveal(travel: number) {
    reveal = Math.max(0, travel);
    search.pullProgress = reveal ? Math.min(reveal / PULL_DISTANCE, 1) : null;
    search.pullStretch = Math.max(
      0,
      resisted(reveal) - resisted(PULL_DISTANCE),
    );
  }

  onScopeDispose(() => {
    window.cancelAnimationFrame(settleFrame);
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

  function settle() {
    const now = performance.now();
    const [pageTravel, isPageMoving] = pageSpring.settle(now);
    movePage(pageTravel);

    // A tap that opens or closes the search meanwhile takes the reveal over.
    if (search.isPulling) {
      const [revealTravel, isRevealMoving] = revealSpring.settle(now);
      if (isRevealMoving) moveReveal(revealTravel);
      else search.pullProgress = null;
    }

    if (isPageMoving || search.isPulling)
      settleFrame = window.requestAnimationFrame(settle);
  }

  /** Lets go of page and search, which carry on at the finger's speed. */
  function release(event: TouchEvent, opens = false) {
    if (!start) return;
    start = undefined;
    if (phase === 'pending') return;
    phase = 'pending';
    if (opens) search.open();
    if (!bounceLimit) {
      movePage(0);
      if (!opens) moveReveal(0);
      return;
    }

    const now = performance.now();
    const velocity = speed.velocity(event.timeStamp) * 1000;
    pageSpring.launch(page, velocity, 0, now);
    revealSpring.launch(reveal, velocity, opens ? PULL_DISTANCE : 0, now);
    moveReveal(reveal);
    settle();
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
    if (search.isPulling) return reveal;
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
      window.cancelAnimationFrame(settleFrame);
      pageStart = page;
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
    movePage(pageStart + dy);
    moveReveal(revealStart + dy);

    const next = reveal >= PULL_DISTANCE ? 'armed' : 'pulling';
    if (next === phase) return;
    phase = next;
    haptic(phase === 'armed' ? 'thresholdActivate' : 'thresholdDeactivate');
  }

  /** A slow pull has to reach the threshold; a flick only has to be headed past it. */
  function isFlick(event: TouchEvent) {
    const velocity = speed.velocity(event.timeStamp);
    return (
      velocity >= FLICK_VELOCITY &&
      reveal >= FLICK_MIN_DISTANCE &&
      reveal + velocity * FLICK_REACH_MS >= PULL_DISTANCE
    );
  }

  function onEnd(event: TouchEvent) {
    if (phase === 'pending' || event.touches.length > 0 || !canPull(event))
      return release(event);
    const flicked = phase === 'pulling' && isFlick(event);
    if (flicked) haptic('thresholdActivate');
    release(event, flicked || phase === 'armed');
  }

  const passive = { passive: true };
  useEventListener(main, 'touchstart', onStart, passive);
  useEventListener(main, 'touchmove', onMove, { passive: false });
  useEventListener(main, 'touchend', onEnd, passive);
  useEventListener(main, 'touchcancel', release, passive);
}
