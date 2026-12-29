import { shallowRef, type Ref } from 'vue';

/** The tab being navigated to, shown as selected until the navigation settles. */
export function usePendingTab<Tab extends string>() {
  const pendingTab: Ref<Tab | null> = shallowRef(null);

  async function selectDuring(tab: Tab, navigate: () => Promise<unknown>) {
    pendingTab.value = tab;
    try {
      await navigate();
    } finally {
      // A blocked or failed navigation hands the selection back to the route,
      // unless a later tap has already claimed it.
      if (pendingTab.value === tab) pendingTab.value = null;
    }
  }

  return { pendingTab, selectDuring };
}
