import { computed, onScopeDispose, shallowRef } from 'vue';
import { useRoute, useRouter, type RouteLocationNormalized } from 'vue-router';

/**
 * The page on screen, or the one on its way there: a selection that follows it
 * answers the press, not the page's code arriving.
 */
export function useDestination() {
  const route = useRoute();
  const router = useRouter();
  const pending = shallowRef<RouteLocationNormalized | null>(null);
  const arrive = () => {
    pending.value = null;
  };

  const stops = [
    router.beforeEach((to) => {
      pending.value = to;
    }),
    router.afterEach(arrive),
    // A navigation that throws never reaches afterEach.
    router.onError(arrive),
  ];
  onScopeDispose(() => stops.forEach((stop) => stop()));

  return computed<Pick<RouteLocationNormalized, 'name' | 'meta'>>(
    () => pending.value ?? route,
  );
}
