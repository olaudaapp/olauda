<script setup lang="ts">
import { focusMainContent } from '@/shell/utils/mainContent';
import { useAppShortcuts } from '@/shell/composables/useAppShortcuts';
import { usePullToSearch } from '@/shell/composables/usePullToSearch';
import { clientPlatform, isNativeApp } from '@/api/platform';
import { provideHeaderOverlay } from '@/shell/composables/useHeaderOverlay';
import { providePageActions } from '@/shell/composables/usePageActions';
import { provideHeaderNotice } from '@/shell/composables/useHeaderNotice';
import AppHeader from '@/shell/components/AppHeader.vue';
import AppSidebarPlaceholder from '@/shell/components/AppSidebarPlaceholder.vue';
import AnnouncementBanner from '@/modules/announcements/components/AnnouncementBanner.vue';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { storeToRefs } from 'pinia';
import { useIsSidebarViewport } from '@/common/composables/useViewport';
import { useElementBounding } from '@vueuse/core';
import { computed, defineAsyncComponent, useTemplateRef } from 'vue';
import { useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';

// Desktop uses the sidebar and narrow screens use the bottom tab bar;
// splitting them keeps either viewport from downloading the other's chrome.
const AppSidebar = defineAsyncComponent({
  loader: () => import('@/shell/components/AppSidebar.vue'),
  loadingComponent: AppSidebarPlaceholder,
  delay: 0,
});
const AppTabBar = defineAsyncComponent(
  () => import('@/shell/components/AppTabBar.vue'),
);
// The iOS app shows the system's own tab bar over the web view instead.
const AppNativeTabBar = defineAsyncComponent(
  () => import('@/shell/components/AppNativeTabBar.vue'),
);
const hasNativeTabBar = clientPlatform === 'ios';

const route = useRoute();
const { t } = useI18n();
const userStore = useUserStore();
const { user } = storeToRefs(userStore);
const hasSidebar = useIsSidebarViewport();

useAppShortcuts();

const headerTitle = computed(() =>
  route.meta.headerTitle ? t(route.meta.headerTitle) : undefined,
);
/** The page's `h1` where it shows none: its title is in the header, or nowhere. */
const hiddenHeading = computed(() => {
  const { headerTitle: inHeader, title, ownHeading } = route.meta;
  if (ownHeading) return undefined;
  const key = inHeader ?? (typeof title === 'function' ? title() : title);
  return key ? t(key) : undefined;
});
const headerOverlay = provideHeaderOverlay();
providePageActions();
provideHeaderNotice();

const main = useTemplateRef('main');
if (isNativeApp) {
  usePullToSearch(main, () => !!user.value && !headerOverlay.value);
}

const sidebar = useTemplateRef('sidebar');
const header = useTemplateRef('header');
const topBarSlot = useTemplateRef('topBarSlot');
const { left: topBarLeft, width: topBarWidth } = useElementBounding(
  topBarSlot,
  { windowScroll: false },
);
const topBarStyle = computed(() => ({
  left: `${topBarLeft.value}px`,
  width: `${topBarWidth.value}px`,
}));
</script>

<template>
  <div class="flex min-h-dvh w-full">
    <!-- Shows only once the keyboard reaches it. Its address stays out of the
         router, which would take it for a page. -->
    <a
      href="#"
      class="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-(--z-toast) focus:rounded-full focus:bg-action focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-on-action"
      @click.prevent="focusMainContent"
    >
      {{ t('shell.actions.skip_to_content') }}
    </a>

    <AppSidebar v-if="user && hasSidebar" ref="sidebar" />

    <div class="flex-1 min-w-0 flex flex-col bg-canvas">
      <!-- Fixed rather than sticky: while Safari rubber-bands past the end of
           the page, WebKit detaches the backing store of any composited layer
           it deems off-screen, which makes a sticky header vanish outright.
           Only fixed layers are exempt. The slot keeps the bar's place in the
           flow and follows the sidebar's width. -->
      <div
        class="fixed top-0 z-(--z-header) flex flex-col"
        :style="topBarStyle"
      >
        <AppHeader ref="header" :title="headerTitle" :overlay="headerOverlay" />
        <AnnouncementBanner
          v-if="user"
          :collapse-target="sidebar?.groupButton ?? header?.groupButton ?? null"
        />
      </div>
      <div ref="topBarSlot" class="shrink-0 h-(--header-height)"></div>

      <!-- A flex column all the way down, so a page can grow to fill the
           viewport below the header without ever adding scroll. -->
      <main
        ref="main"
        class="relative flex flex-1 flex-col overflow-x-clip pb-(--tab-bar-height) outline-none"
      >
        <h1 v-if="hiddenHeading" class="sr-only">{{ hiddenHeading }}</h1>
        <div
          key="content"
          :class="{
            'max-w-200 mx-auto p-0 bg-canvas': !$route.meta.fullWidth,
          }"
          class="flex w-full flex-1 flex-col"
        >
          <router-view v-slot="{ Component }">
            <!-- One page instance per group: group pages read their id once. -->
            <component
              :is="Component"
              :key="$route.params.groupId || 'default'"
            />
          </router-view>
        </div>
      </main>
    </div>

    <template v-if="user && !hasSidebar">
      <AppNativeTabBar v-if="hasNativeTabBar" />
      <AppTabBar v-else />
    </template>
  </div>
</template>
