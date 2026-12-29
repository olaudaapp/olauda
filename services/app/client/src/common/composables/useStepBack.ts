import { useRouter, type RouteLocationRaw } from 'vue-router';

/**
 * Leaves a page for the one before it, which keeps the history as it was and
 * that page where it was left. Opened from a link, there is nothing of this
 * app to step back to, so it goes to `fallback`.
 */
export function useStepBack(fallback: () => RouteLocationRaw) {
  const router = useRouter();

  return function stepBack() {
    if (router.options.history.state.back) router.back();
    else void router.push(fallback());
  };
}
