import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { SettingsPage } from '@/common/types';

/**
 * Settings whose route names the page shown by its `tab` and `subTab`: a list
 * of the tabs without either. A page slides in forward from the one above it,
 * and backward out of it.
 */
export function useSettingsPanes<Page extends SettingsPage>(
  pages: readonly Page[],
  settings: { name: string; params?: Record<string, string> },
) {
  const route = useRoute();
  const router = useRouter();

  const routeParam = (name: string) => {
    const value = route.params[name];
    return typeof value === 'string' ? value : '';
  };
  const tab = computed(() => routeParam('tab'));
  const subTab = computed(() => routeParam('subTab'));

  const tabs = pages.filter((page) => !page.subTab);
  /** Missing for a page that is about one of many, such as a member. */
  const shownPage = computed(() =>
    pages.find(
      (page) => page.tab === tab.value && (page.subTab ?? '') === subTab.value,
    ),
  );
  const shownTab = computed(() => tabs.find((page) => page.tab === tab.value));

  const paneKey = computed(
    () => [tab.value, subTab.value].filter(Boolean).join('-') || 'master',
  );

  const direction = ref<'forward' | 'backward'>('forward');
  watch([tab, subTab], ([newTab, newSubTab], [oldTab, oldSubTab]) => {
    const [next, previous] =
      newTab !== oldTab ? [newTab, oldTab] : [newSubTab, oldSubTab];
    if (next && !previous) direction.value = 'forward';
    else if (!next && previous) direction.value = 'backward';
  });

  /** To the tab from a page below it, and to the list from a tab. */
  function goUp() {
    direction.value = 'backward';
    void router.push({
      name: settings.name,
      params: {
        ...settings.params,
        ...(subTab.value ? { tab: tab.value } : {}),
      },
    });
  }

  return { tab, subTab, tabs, shownPage, shownTab, paneKey, direction, goUp };
}
