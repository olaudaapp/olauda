import { onScopeDispose } from 'vue';

type ScrollWrapper = (scroll: () => void) => void;

const wrappers = new Set<ScrollWrapper>();

/**
 * Registers `wrap` around programmatic window scrolls (such as placing an
 * infinite list at its resting offset) so the tab bar preserves its open state
 * across them instead of reading the jump as the user scrolling down.
 */
export function useTabBarScroll(wrap: ScrollWrapper) {
  wrappers.add(wrap);
  onScopeDispose(() => {
    wrappers.delete(wrap);
  });
}

/**
 * Runs a programmatic window scroll (`window.scrollTo` / `window.scrollBy`)
 * without letting the tab bar treat the jump as the user scrolling down.
 */
export function scrollKeepingTabBar(scroll: () => void) {
  let run = scroll;
  for (const wrap of wrappers) {
    const next = run;
    run = () => wrap(next);
  }
  run();
}
