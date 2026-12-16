import { readonly, ref } from 'vue';
import type { Router } from 'vue-router';
import { clientPlatform } from '@/api/platform';

/*
 * Some steps through history are animated by the system itself, such as a
 * swipe back in Safari or in the iOS app's web view, which moves the page
 * aside over a snapshot of the one before it. The page then swaps at once
 * rather than animate the step a second time. Safari says so on the step
 * (PopStateEvent.hasUAVisualTransition); the iOS app's web view does not
 * reliably, so the app reports its swipe itself (reportSystemSwipe).
 */

/*
 * Should a report not come, the iOS app knows the step all the same: it has
 * no browser buttons, so a step through history the app did not take itself
 * can only be one of the web view's swipes.
 */
const stepsOnlyBySwipeOrApp = clientPlatform === 'ios';

export type SystemSwipePhase = 'began' | 'ended';

/*
 * How long after a swipe ends its step through history may still arrive, and
 * the page may still be settling into it: WebKit holds the page's rendering
 * until its own animation has finished.
 */
const SWIPE_SETTLE_MS = 1000;

/** Set on the root while a swipe animates the page, see style.css. */
const SWIPE_ATTRIBUTE = 'data-system-swipe';

let isSwiping = false;
let swipeEndedAt = Number.NEGATIVE_INFINITY;
let settleTimer: ReturnType<typeof setTimeout> | undefined;

const isAnimatedBySystem = ref(false);

function isWithinSwipe() {
  return isSwiping || performance.now() - swipeEndedAt < SWIPE_SETTLE_MS;
}

/*
 * Holds every transition while the swipe animates the page, so nothing the
 * step changes (a header, a banner, a page sliding) moves on its own beneath
 * or after the system's animation.
 */
function holdTransitions() {
  clearTimeout(settleTimer);
  document.documentElement.setAttribute(SWIPE_ATTRIBUTE, '');
}

function holdTransitionsUntilSettled() {
  holdTransitions();
  settleTimer = setTimeout(
    () => document.documentElement.removeAttribute(SWIPE_ATTRIBUTE),
    SWIPE_SETTLE_MS,
  );
}

/** Reports the system's own swipe through history beginning or ending. */
export function reportSystemSwipe(phase: SystemSwipePhase) {
  if (phase === 'began') {
    isSwiping = true;
    holdTransitions();
    return;
  }
  isSwiping = false;
  swipeEndedAt = performance.now();
  holdTransitionsUntilSettled();
}

/** Records, for every navigation of `router`, whether the system animated it. */
export function trackSystemNavigationTransitions(router: Router) {
  // The router steps through history only through `go`; `back` and
  // `forward` are rebound to it, as the router calls its own `go` directly.
  let pendingAppSteps = 0;
  const go = router.go.bind(router);
  router.go = (delta) => {
    pendingAppSteps += 1;
    go(delta);
  };
  router.back = () => router.go(-1);
  router.forward = () => router.go(1);

  let isPopAnimated = false;
  let isPopSwiped = false;
  let wasPop = false;
  window.addEventListener('popstate', (event) => {
    wasPop = true;
    const isAppStep = pendingAppSteps > 0;
    if (isAppStep) pendingAppSteps -= 1;
    isPopSwiped = isWithinSwipe() || (stepsOnlyBySwipeOrApp && !isAppStep);
    isPopAnimated = event.hasUAVisualTransition === true || isPopSwiped;
    // Released even should the router not follow the step.
    if (isPopSwiped) holdTransitionsUntilSettled();
  });
  // Before the route's watchers run, which read it as the page changes.
  router.afterEach(() => {
    isAnimatedBySystem.value = isPopAnimated;
    // The page settles into the swiped step from here on.
    if (isPopSwiped) holdTransitionsUntilSettled();
    // A step the browser had nowhere to take never arrives, so it is not
    // left waiting to claim a later swipe.
    if (!wasPop) pendingAppSteps = 0;
    isPopAnimated = false;
    isPopSwiped = false;
    wasPop = false;
  });
}

/** Whether the system animated the latest navigation itself. */
export function useSystemNavigationTransition() {
  return readonly(isAnimatedBySystem);
}
