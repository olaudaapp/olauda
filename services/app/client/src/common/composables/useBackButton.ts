import {
  computed,
  onActivated,
  onDeactivated,
  onScopeDispose,
  ref,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue';

/** How many back buttons to the page before are on screen. */
const shownCount = ref(0);

/**
 * Whether the page on screen shows a back button to the page before it, as a
 * page drilled down into does, and so goes back with a swipe as well
 * (useNativeSwipeBack).
 */
export const isBackButtonShown = computed(() => shownCount.value > 0);

/**
 * Reports whether a page's back button to the page before it is shown,
 * `isShown`, for as long as the page is on screen: a page kept alive out of
 * sight shows none.
 */
export function useBackButton(isShown: MaybeRefOrGetter<boolean>) {
  const isOnScreen = ref(true);
  onActivated(() => {
    isOnScreen.value = true;
  });
  onDeactivated(() => {
    isOnScreen.value = false;
  });

  let isCounted = false;
  function count(shown: boolean) {
    if (shown === isCounted) return;
    isCounted = shown;
    shownCount.value += shown ? 1 : -1;
  }

  watch(() => isOnScreen.value && toValue(isShown), count, {
    immediate: true,
  });
  onScopeDispose(() => count(false));
}
