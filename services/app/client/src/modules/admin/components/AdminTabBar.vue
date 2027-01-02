<script setup lang="ts">
import { computed, markRaw, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { NavItem } from '@/common/components/BaseTabs.vue';
import { usePendingTab } from '@/common/composables/usePendingTab';
import { useIsOnScreenKeyboardOpen } from '@/common/composables/useViewport';
import { MoreIcon } from '@/common/icons';
import { useAdminNav } from '@/modules/admin/composables/useAdminNav';
import { ADMIN_PAGES, ADMIN_TAB_PAGES } from '@/modules/admin/utils/adminPages';
import { plural } from '@/modules/admin/utils/format';
import { useTabBarHeight } from '@/shell/composables/useTabBarHeight';
import { reselectTab } from '@/shell/composables/useTabReselect';

/** The tab that lists every page without a tab of its own. */
const MORE = 'more';

const route = useRoute();
const router = useRouter();
const isKeyboardOpen = useIsOnScreenKeyboardOpen();

const { groups } = useAdminNav();
const isTabPage = (id: string) => ADMIN_TAB_PAGES.some((tab) => tab === id);

/** The tabs with how much waits behind each, as in the sidebar. */
const items = computed<NavItem[]>(() => {
  const entries = groups.value.flatMap((group) => group.entries);
  const badgeOf = (pages: typeof entries) => {
    const count = pages.reduce((sum, page) => sum + page.count, 0);
    if (!count) return undefined;
    const isProblem = pages.some(({ urgent }) => urgent);
    return {
      count,
      label: isProblem ? plural(count, 'problem') : `${count} open`,
    };
  };
  return [
    ...entries
      .filter(({ id }) => isTabPage(id))
      .map((entry) => ({
        id: entry.id,
        label: entry.label,
        icon: markRaw(entry.icon),
        badge: badgeOf([entry]),
      })),
    {
      id: MORE,
      label: 'More',
      icon: markRaw(MoreIcon),
      badge: badgeOf(entries.filter(({ id }) => !isTabPage(id))),
    },
  ];
});

const { pendingTab, selectDuring } = usePendingTab<string>();
const activeTab = computed(
  () =>
    pendingTab.value ??
    ADMIN_TAB_PAGES.find((id) => id === route.meta.adminPage) ??
    MORE,
);

/**
 * Tapped again, a tab scrolls its page to the top. From an account or a group,
 * the tab of the page that led there leads back to its place.
 */
function select(id: string) {
  const page = ADMIN_TAB_PAGES.find((candidate) => candidate === id);
  const name = page ? ADMIN_PAGES[page].route : 'admin-more';
  if (route.name === name) {
    reselectTab(name);
    return;
  }
  const { back } = router.options.history.state;
  if (
    Object.keys(route.params).length > 0 &&
    typeof back === 'string' &&
    router.resolve(back).name === name
  ) {
    router.back();
    return;
  }
  void selectDuring(id, () => router.push({ name }));
}

const barEl = ref<HTMLElement | null>(null);
useTabBarHeight(barEl);
</script>

<template>
  <!-- Mirrors AppTabBar: see there for the safe-area and transition choices. -->
  <Transition
    appear
    enter-active-class="transition-[translate,scale] duration-600 ease-spring"
    leave-active-class="transition-[translate,scale] duration-250 ease-exit"
    enter-from-class="translate-y-full scale-90"
    leave-to-class="translate-y-full scale-90"
  >
    <nav
      v-show="!isKeyboardOpen"
      ref="barEl"
      aria-label="Superadmin"
      class="pointer-events-none fixed inset-x-0 bottom-0 z-tab-bar flex origin-bottom justify-center pt-2 pr-(--tab-bar-inset-right) pb-[max(--spacing(2),min(var(--tab-bar-margin),env(safe-area-inset-bottom)))] pl-(--tab-bar-inset-left) sidebar:hidden print:hidden"
    >
      <BaseTabs
        class="pointer-events-auto max-w-md min-w-[min(var(--tabs-natural-width,0px),100%+2*var(--tab-bar-reach))]"
        variant="tab-bar"
        :items="items"
        :active-id="activeTab"
        @change="select"
        @reselect="select"
      />
    </nav>
  </Transition>
</template>
