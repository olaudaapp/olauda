import { readonly, ref } from 'vue';
import type { Router } from 'vue-router';

/*
 * Some steps through history are animated by the browser itself, such as a
 * swipe back in Safari or in the iOS app's web view, which moves the page
 * aside over a snapshot of the one before it. The browser says so on the
 * popstate event (hasUAVisualTransition), and the page then swaps at once
 * rather than slide a second time.
 */

/** Whether this browser tells which steps through history it animated. */
export const reportsSystemNavigationTransitions =
  typeof PopStateEvent !== 'undefined' &&
  'hasUAVisualTransition' in PopStateEvent.prototype;

const isAnimatedBySystem = ref(false);

/** Records, for every navigation of `router`, whether the browser animated it. */
export function trackSystemNavigationTransitions(router: Router) {
  let isPopAnimated = false;
  window.addEventListener('popstate', (event) => {
    isPopAnimated = event.hasUAVisualTransition === true;
  });
  // Before the route's watchers run, which read it as the page changes.
  router.afterEach(() => {
    isAnimatedBySystem.value = isPopAnimated;
    isPopAnimated = false;
  });
}

/** Whether the browser animated the latest navigation itself. */
export function useSystemNavigationTransition() {
  return readonly(isAnimatedBySystem);
}
