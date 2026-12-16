import {
  computed,
  onScopeDispose,
  ref,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { isBackButtonShown } from '@/common/composables/useBackButton';
import { reportSystemSwipe } from '@/common/composables/useSystemNavigationTransition';
import { nativeSwipeBack } from '@/shell/utils/nativeSwipeBack';

/**
 * Lets the iOS web view's own swipe from the screen's edge go back wherever
 * the page shows a back button to the page before it, as a navigation
 * stack's swipe does. A tab's own page shows none, so the swipe never steps
 * into whatever came before it. WebKit slides the page over a snapshot of
 * the one before it, beneath the system's tab bar, and tells the page as
 * the swipe begins and ends (useSystemNavigationTransition), so the page
 * does not animate the step again.
 */
export function useNativeSwipeBack(options: {
  /** While an overlay is open, the page beneath it stays. */
  disabled: MaybeRefOrGetter<boolean>;
}) {
  const route = useRoute();
  const router = useRouter();

  // The history is not reactive; it has moved by the time the route has.
  const hasPageBehind = ref(false);
  watch(
    () => route.fullPath,
    () => {
      hasPageBehind.value = !!router.options.history.state.back;
    },
    { immediate: true },
  );

  const enabled = computed(
    () =>
      isBackButtonShown.value &&
      hasPageBehind.value &&
      !toValue(options.disabled),
  );

  watch(enabled, (enabled) => nativeSwipeBack.setEnabled({ enabled }), {
    immediate: true,
  });
  const swipeListener = nativeSwipeBack.addListener('swipe', ({ phase }) =>
    reportSystemSwipe(phase),
  );
  onScopeDispose(() => {
    nativeSwipeBack.setEnabled({ enabled: false });
    void swipeListener.then((handle) => handle.remove());
  });
}
