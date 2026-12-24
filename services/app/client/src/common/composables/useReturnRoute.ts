import { toValue, type MaybeRefOrGetter } from 'vue';
import { useRoute, useRouter, type RouteLocationRaw } from 'vue-router';

/**
 * Leaves a page the way closing an overlay would: back to the page it was
 * opened from, past every step taken within it, or to `fallback` when it was
 * opened directly.
 */
export function useReturnRoute(fallback: MaybeRefOrGetter<RouteLocationRaw>) {
  const route = useRoute();
  const router = useRouter();
  const position = () => Number(router.options.history.state.position ?? 0);

  // Read once on setup: navigations within the page (e.g. between its tabs)
  // reuse this instance and would otherwise make the origin one of its own tabs.
  const origin = router.options.history.state.back;
  const originPosition = position() - 1;
  // After a reload, the entry before can be a tab or step of the page itself.
  const canReturn =
    typeof origin === 'string' && router.resolve(origin).name !== route.name;

  function leave() {
    if (!canReturn) {
      void router.push(toValue(fallback));
      return;
    }
    // Goes back rather than opening the origin anew: that would put this page
    // before it, and the two pages' back buttons would lead to each other.
    const steps = position() - originPosition;
    // None are left when pressed again while the origin is still loading.
    if (steps > 0) router.go(-steps);
  }

  return { leave, canReturn };
}
