<script setup lang="ts">
import { useRoute } from 'vue-router';
import { useStepBack } from '@/common/composables/useStepBack';
import { useIsSidebarViewport } from '@/common/composables/useViewport';
import AdminTabBar from '@/modules/admin/components/AdminTabBar.vue';
import { ADMIN_PAGES, ADMIN_TAB_PAGES } from '@/modules/admin/utils/adminPages';
import { useHeaderOverlay } from '@/shell/composables/useHeaderOverlay';

/** Lists keep their place and filters behind a page opened from them. */
const KEPT_PAGES = [
  'AdminReportsPage',
  'AdminUsersPage',
  'AdminGroupsPage',
  'AdminLogPage',
];

const route = useRoute();
const hasSidebar = useIsSidebarViewport();

// A page the tab bar has no tab for leads back to the list of such pages, or
// to where it was opened from.
const leave = useStepBack(() => ({ name: 'admin-more' }));
useHeaderOverlay(() => {
  const { adminPage } = route.meta;
  if (hasSidebar.value || !adminPage) return undefined;
  if (ADMIN_TAB_PAGES.some((id) => id === adminPage)) return undefined;
  return { title: ADMIN_PAGES[adminPage].label, back: leave };
});
</script>

<template>
  <div class="flex flex-1 flex-col">
    <!-- Grows with the page, so one that shows little can fill it. -->
    <div class="flex min-w-0 flex-1 flex-col px-4 pt-3 pb-12 md:px-8 md:pb-16">
      <router-view v-slot="{ Component: page }">
        <KeepAlive :include="KEPT_PAGES">
          <component :is="page" />
        </KeepAlive>
      </router-view>
    </div>
    <AdminTabBar v-if="!hasSidebar" />
  </div>
</template>
