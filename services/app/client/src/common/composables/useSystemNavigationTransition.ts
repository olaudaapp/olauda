import { readonly, ref } from 'vue';
import type { Router } from 'vue-router';
import { clientPlatform } from '@/api/platform';

/*
 * Some steps through history are animated by the browser itself, such as a
 * swipe back in Safari or in the iOS app's web view, which moves the page
 * aside over a snapshot of the one before it. Some say so on the step
 * (PopStateEvent.hasUAVisualTransition). The page then swaps at once rather
 * than slide a second time.
 */

/*
 * The iOS app's web view does not reliably say so on the step it animated
 * (PopStateEvent.hasUAVisualTransition), but it needs no telling: the app
 * has no browser buttons, so a step through history the app did not take
 * itself is one of the web view's swipes.
 */
const stepsOnlyBySwipeOrApp = clientPlatform === 'ios';

const isAnimatedBySystem = ref(false);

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
  let wasPop = false;
  window.addEventListener('popstate', (event) => {
    wasPop = true;
    const isAppStep = pendingAppSteps > 0;
    if (isAppStep) pendingAppSteps -= 1;
    isPopAnimated =
      event.hasUAVisualTransition === true ||
      (stepsOnlyBySwipeOrApp && !isAppStep);
  });
  // Before the route's watchers run, which read it as the page changes.
  router.afterEach(() => {
    isAnimatedBySystem.value = isPopAnimated;
    // A step the browser had nowhere to take never arrives, so it is not
    // left waiting to claim a later swipe.
    if (!wasPop) pendingAppSteps = 0;
    isPopAnimated = false;
    wasPop = false;
  });
}

/** Whether the system animated the latest navigation itself. */
export function useSystemNavigationTransition() {
  return readonly(isAnimatedBySystem);
}
