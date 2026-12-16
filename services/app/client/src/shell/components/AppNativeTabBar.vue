<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue';
import type { PluginListenerHandle } from '@capacitor/core';
import { isOverlayOpen } from '@/common/composables/useOverlayLayer';
import { useIsOnScreenKeyboardOpen } from '@/common/composables/useViewport';
import { useGroupTabs } from '@/shell/composables/useGroupTabs';
import { useNativePageActions } from '@/shell/composables/useNativePageActions';
import { useNativeSwipeBack } from '@/shell/composables/useNativeSwipeBack';
import { usePageActionsHost } from '@/shell/composables/usePageActions';
import { useTabBarHeight } from '@/shell/composables/useTabBarHeight';
import { nativePageActions } from '@/shell/utils/nativePageActions';
import { nativeTabBar, type NativeTab } from '@/shell/utils/nativeTabBar';

/*
 * The iOS app's tab bar is the system's own (ios/App/App/NativeTabsController
 * .swift), laid over the web view. This keeps it in step with the router,
 * moves it aside while an overlay is open, since the web draws every overlay
 * below it, and docks the page's actions beside it: from iOS 26 on as the
 * system's glass buttons, at both ends of the bar (NativeTabsController
 * .swift), before that as the web's, above its end. Wherever the page shows a
 * back button, the web view's swipe back steps back beneath it.
 */

const { tabs, routeTab, openTab } = useGroupTabs();
const pageActions = usePageActionsHost();
const isKeyboardOpen = useIsOnScreenKeyboardOpen();

pageActions.dockSize.value = 'lg';

const hasActions = computed(() => pageActions.count.value > 0);
/** The page belongs to a tab, so the bar is its place to stay. */
const hasBar = computed(() => !!routeTab.value);
/** How far the bar reaches up from the bottom edge, in px. */
const barFootprint = ref(0);

/**
 * Who draws the page's actions. Undecided until the app answers, which takes
 * a moment, so they never show twice.
 */
const actionsHost = ref<'pending' | 'native' | 'web'>('pending');
nativePageActions
  .isAvailable()
  .then(({ available }) => {
    actionsHost.value = available ? 'native' : 'web';
  })
  .catch(() => {
    actionsHost.value = 'web';
  });

watch(
  actionsHost,
  (host) => {
    pageActions.dockIsNative.value = host === 'native';
  },
  { immediate: true },
);
onBeforeUnmount(() => {
  pageActions.dockIsNative.value = false;
});

/**
 * Whether the system's glass buttons stand in the bar's row, as on a
 * landscape iPhone, so no row above the bar is kept for them.
 */
const actionsBesideBar = ref(false);

useNativePageActions(
  () => (actionsHost.value === 'native' ? pageActions.dockTarget.value : null),
  {
    aboveBar: hasBar,
    hidden: () => isOverlayOpen.value || isKeyboardOpen.value,
  },
);

useNativeSwipeBack({ disabled: isOverlayOpen });

watch(
  tabs,
  (current) => {
    const nativeTabs: NativeTab[] = current.map((tab) => ({
      id: tab.id,
      title: tab.label,
      symbols: tab.symbols,
      selectedSymbols: tab.selectedSymbols,
    }));
    nativeTabBar.setTabs({ tabs: nativeTabs, selected: routeTab.value });
  },
  { immediate: true },
);

// Without a tab the bar is hidden and keeps its last one for coming back.
watch(routeTab, (id) => {
  if (id) nativeTabBar.select({ id });
});

// An overlay steps it aside without the page losing the room it keeps for
// the bar, so nothing under the overlay moves.
watch(
  () => !hasBar.value || isOverlayOpen.value || isKeyboardOpen.value,
  (hidden) => nativeTabBar.setHidden({ hidden, animated: true }),
  { immediate: true },
);

/** The last tap, so an earlier navigation settling late leaves it alone. */
let lastTap = 0;

/**
 * The bar has already selected the tab tapped. Once the navigation settles,
 * however it went, the bar shows the route's tab again, which is the tapped
 * one unless the navigation failed or went elsewhere.
 */
async function open(id: string) {
  const tap = ++lastTap;
  try {
    await openTab(id);
  } finally {
    if (tap === lastTap) nativeTabBar.select({ id: routeTab.value });
  }
}

const listeners: Promise<PluginListenerHandle>[] = [
  nativeTabBar.addListener('select', ({ id }) => void open(id)),
  nativeTabBar.addListener('reselect', ({ id }) => void open(id)),
  nativeTabBar.addListener('footprint', ({ height }) => {
    barFootprint.value = height;
  }),
  nativePageActions.addListener('placement', ({ besideBar }) => {
    actionsBesideBar.value = besideBar;
  }),
];
void nativeTabBar.getFootprint().then(({ height }) => {
  // A report from the bar's first layout may have come in already.
  if (height > 0) barFootprint.value = height;
});
watch(actionsHost, (host) => {
  if (host !== 'native') return;
  void nativePageActions.getPlacement().then(({ besideBar }) => {
    actionsBesideBar.value = besideBar;
  });
});

onBeforeUnmount(() => {
  nativeTabBar.setHidden({ hidden: true, animated: true });
  for (const listener of listeners) {
    void listener.then((handle) => handle.remove());
  }
});

const dock = useTemplateRef<HTMLElement>('dock');
useTabBarHeight(dock);
</script>

<template>
  <!-- Spans the bottom edge only for its padding: the room the bar takes,
       which pages keep free through --tab-bar-height, with the page's actions
       above it at the end of the row. The system's glass buttons stand at
       both ends of the row above the bar, as tall as the web's 'lg' ones, and
       the row keeps their room, or in the bar's own row on a landscape iPhone,
       which needs none; the web renders them out of sight for them to read. -->
  <div
    v-show="!isKeyboardOpen && (hasBar || hasActions)"
    ref="dock"
    class="pointer-events-none fixed inset-x-0 bottom-0 z-(--z-tab-bar) flex justify-end pr-(--tab-bar-inset-right) pl-(--tab-bar-inset-left) print:hidden"
    :class="
      hasBar
        ? 'pb-[calc(var(--native-tab-bar-footprint)+--spacing(2))]'
        : 'pb-[max(--spacing(2),min(var(--tab-bar-margin),env(safe-area-inset-bottom)))]'
    "
    :style="{ '--native-tab-bar-footprint': `${barFootprint}px` }"
  >
    <div
      v-if="actionsHost === 'web'"
      :ref="pageActions.dockTarget"
      class="pointer-events-auto flex items-center gap-2"
    ></div>
    <template v-else-if="actionsHost === 'native'">
      <div
        v-if="hasActions && !actionsBesideBar"
        class="h-12"
        aria-hidden="true"
      ></div>
      <div :ref="pageActions.dockTarget" hidden></div>
    </template>
  </div>
</template>
