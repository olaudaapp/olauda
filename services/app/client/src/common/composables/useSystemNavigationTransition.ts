import { readonly, ref } from 'vue';
import type { Router } from 'vue-router';
import { clientPlatform } from '@/api/platform';

/*
 * Some steps through history are animated by the system itself, such as a
 * swipe back in Safari or in the iOS app's web view, which moves the page
 * aside over a snapshot of the one before it. The page then takes the step
 * without animating it again. Safari says so on the step
 * (PopStateEvent.hasUAVisualTransition). The iOS app's web view does not
 * reliably, but has no browser buttons either: a step the app did not take
 * itself is the swipe's.
 */
const stepsOnlyBySwipeOrApp = clientPlatform === 'ios';

/** How long the page takes to settle into a step the system animated. */
const SETTLE_MS = 1000;

const isAnimatedBySystem = ref(false);
let settleTimer: ReturnType<typeof setTimeout> | undefined;

/*
 * Nothing the step changes (a header, a banner) moves on its own beneath or
 * after the system's animation; see `data-system-navigation` in style.css.
 */
function holdTransitions() {
  const root = document.documentElement;
  root.setAttribute('data-system-navigation', '');
  clearTimeout(settleTimer);
  settleTimer = setTimeout(
    () => root.removeAttribute('data-system-navigation'),
    SETTLE_MS,
  );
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
  window.addEventListener('popstate', (event) => {
    const isAppStep = pendingAppSteps > 0;
    if (isAppStep) pendingAppSteps -= 1;
    isPopAnimated =
      event.hasUAVisualTransition === true ||
      (stepsOnlyBySwipeOrApp && !isAppStep);
    if (isPopAnimated) holdTransitions();
  });
  // Before the route's watchers run, which read it as the page changes.
  router.afterEach(() => {
    isAnimatedBySystem.value = isPopAnimated;
    isPopAnimated = false;
  });
}

/** Whether the system animated the latest navigation itself. */
export function useSystemNavigationTransition() {
  return readonly(isAnimatedBySystem);
}
