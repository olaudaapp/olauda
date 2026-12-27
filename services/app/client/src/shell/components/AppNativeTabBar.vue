<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  ref,
  useTemplateRef,
  watch,
  watchEffect,
} from 'vue';
import type { PluginListenerHandle } from '@capacitor/core';
import { useCssVar } from '@vueuse/core';
import {
  isOverlayOpen,
  isPageCovered,
} from '@/common/composables/useOverlayLayer';
import { useIsOnScreenKeyboardOpen } from '@/common/composables/useViewport';
import { useSearchModal } from '@/modules/search/stores/useSearchModal';
import { useGroupTabs } from '@/shell/composables/useGroupTabs';
import { useNativePageActions } from '@/shell/composables/useNativePageActions';
import { useNativeSwipeBack } from '@/shell/composables/useNativeSwipeBack';
import { usePageActionsHost } from '@/shell/composables/usePageActions';
import { useTabBarHeight } from '@/shell/composables/useTabBarHeight';
import { nativePageActions } from '@/shell/utils/nativePageActions';
import {
  nativeTabBar,
  type NativeTab,
  type NativeTabBarPlace,
} from '@/shell/utils/nativeTabBar';

/*
 * The iOS app's tab bar is the system's own (ios/App/App/NativeTabsController
 * .swift), laid over the web view. This keeps it in step with the router,
 * moves it aside while an overlay is open, since the web draws every overlay
 * below it, and docks the page's actions at both ends of it: from iOS 26 on as
 * the system's glass buttons (NativeTabsController.swift), before that as the
 * web's, above the bar. Wherever the page shows a back button, the web view's swipe back steps back beneath it. On an iPad the
 * bar stands in the middle of the header, and only the page's actions are left
 * at the bottom.
 */

const { tabs, routeTab, openTab } = useGroupTabs();
const pageActions = usePageActionsHost();
const isKeyboardOpen = useIsOnScreenKeyboardOpen();
const searchModal = useSearchModal();

pageActions.dockSize.value = 'lg';

const hasActions = computed(() => pageActions.count.value > 0);
/** The page belongs to a tab, so the bar is its place to stay. */
const hasBar = computed(() => !!routeTab.value);
const barPlace = ref<NativeTabBarPlace>({
  edge: 'bottom',
  height: 0,
  width: 0,
  center: 0,
});
const isBarInHeader = computed(() => barPlace.value.edge === 'top');
/** The bar leaves the page's bottom to the actions. */
const hasBarBelow = computed(() => hasBar.value && !isBarInHeader.value);

/**
 * What the bar steps aside for: any overlay and the keyboard at the bottom. In
 * the header, a menu opens clear of it, but the search takes its place.
 */
const isBarCovered = computed(() =>
  isBarInHeader.value
    ? isPageCovered.value || searchModal.isVisible || searchModal.isPulling
    : isOverlayOpen.value || isKeyboardOpen.value,
);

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
 * landscape iPhone, or above a bar at the screen's side, as on an iPhone Duo,
 * so no row at the page's bottom is kept for them.
 */
const actionsBesideBar = ref(false);

useNativePageActions(
  () => (actionsHost.value === 'native' ? pageActions.dockTarget.value : null),
  {
    aboveBar: hasBarBelow,
    hidden: () => isBarCovered.value || isKeyboardOpen.value,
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
  () => !hasBar.value || isBarCovered.value,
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
  nativeTabBar.addListener('place', (place) => {
    barPlace.value = place;
  }),
  nativePageActions.addListener('placement', ({ besideBar }) => {
    actionsBesideBar.value = besideBar;
  }),
];
void nativeTabBar.getPlace().then((place) => {
  // A report from the bar's first layout may have come in already.
  if (place.height > 0 || place.width > 0) barPlace.value = place;
});

const HEADER_TABS_GAP = 16;
const headerLeadingWidth = useCssVar('--header-leading-width');
watchEffect(() => {
  headerLeadingWidth.value =
    hasBar.value && isBarInHeader.value
      ? `calc(50% - ${barPlace.value.width / 2 + HEADER_TABS_GAP}px)`
      : '';
});
watch(actionsHost, (host) => {
  if (host !== 'native') return;
  void nativePageActions.getPlacement().then(({ besideBar }) => {
    actionsBesideBar.value = besideBar;
  });
});

// The header's row is centred on the bar, also on a page without it, so the
// row stays where it is from one page to the next.
const headerRowHeight = useCssVar('--header-row-height');
watchEffect(() => {
  headerRowHeight.value = isBarInHeader.value
    ? `${2 * barPlace.value.center}px`
    : '';
});

onBeforeUnmount(() => {
  headerLeadingWidth.value = '';
  headerRowHeight.value = '';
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
       above it at both ends of the row. The system's glass buttons stand at
       both ends of the row above the bar, as tall as the web's 'lg' ones, and
       the row keeps their room, or in the bar's own row on a landscape iPhone
       and at the screen's side on an iPhone Duo, which need none; the web renders them out of sight for them to read. -->
  <div
    v-show="!isKeyboardOpen && (hasBarBelow || hasActions)"
    ref="dock"
    class="pointer-events-none fixed inset-x-0 bottom-0 z-(--z-tab-bar) flex justify-end pr-(--tab-bar-inset-right) pl-(--tab-bar-inset-left) print:hidden"
    :class="
      hasBarBelow
        ? 'pb-[calc(var(--native-tab-bar-footprint)+--spacing(2))]'
        : 'pb-[max(--spacing(2),min(var(--tab-bar-margin),env(safe-area-inset-bottom)))]'
    "
    :style="{ '--native-tab-bar-footprint': `${barPlace.height}px` }"
  >
    <div
      v-if="actionsHost === 'web'"
      :ref="pageActions.dockTarget"
      class="flex flex-1 items-center justify-end gap-2"
      :class="{ 'before:order-1 before:grow': hasBarBelow }"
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
