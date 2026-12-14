<script setup lang="ts">
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import {
  PanelLeft,
  House,
  UsersRound,
  ListTodo,
  CalendarDays,
  NotebookText,
  Settings,
  Search,
  Star,
} from '@lucide/vue';
import AccountMenu from '@/modules/account/components/AccountMenu.vue';
import GroupCreateMenu from '@/modules/groups/components/GroupCreateMenu.vue';
import { useSearchModal } from '@/modules/search/stores/useSearchModal';
import { useSidebarStore } from '@/shell/stores/useSidebarStore';
import { storeToRefs } from 'pinia';
import { computed } from 'vue';
import { useLogout } from '@/modules/auth/composables/useLogout';
import { useRoute } from 'vue-router';
import AppSidebarButton from './AppSidebarButton.vue';
import AppSidebarSection, {
  type SidebarSectionPage,
} from './AppSidebarSection.vue';
import { useI18n } from 'vue-i18n';
import { useGroupAction } from '@/modules/groups/composables/useGroupAction';
import { useAdminNav } from '@/modules/admin/composables/useAdminNav';

const { t } = useI18n();
const performLogout = useLogout();

const userStore = useUserStore();
const { user, isSuperadmin } = storeToRefs(userStore);

const { contextGroupId } = useGroups();
const route = useRoute();

const sidebarStore = useSidebarStore();
const { expanded: isExpanded } = storeToRefs(sidebarStore);
const searchModal = useSearchModal();
const { groupPageRoute } = useGroupAction();
const {
  navItems: adminNavItems,
  activeTab: activeAdminTab,
  selectTab: selectAdminTab,
} = useAdminNav();

const isInAdminArea = computed(() => route.meta.navItem === 'super-admin');
const adminPages = computed<SidebarSectionPage[]>(() =>
  adminNavItems.value.map(({ id, label, icon, name }) => ({
    id,
    label,
    icon,
    to: { name },
  })),
);

function toggleExpanded() {
  sidebarStore.toggle();
}
</script>

<template>
  <aside
    class="sidebar sticky top-0 flex flex-col justify-between shrink-0 overflow-hidden h-dvh p-2.5 pt-[max(--spacing(2.5),env(safe-area-inset-top))] bg-glass backdrop-blur-[2px] backdrop-saturate-150 border-r border-ghost-border z-(--z-header) sidebar-motion"
    :class="isExpanded ? 'w-64' : 'w-[61px]'"
    :data-expanded="isExpanded || undefined"
  >
    <!-- Widened to the sidebar's edges so the active markers aren't clipped. -->
    <div
      class="flex flex-col gap-4 flex-1 min-h-0 -mx-2.5 px-2.5 overflow-y-auto overflow-x-hidden scrollbar-hide"
    >
      <AppSidebarButton
        :label="
          isExpanded
            ? t('shell.sidebar.actions.collapse')
            : t('shell.sidebar.actions.expand')
        "
        :shortcut="['ctrl', 'shift', 'd']"
        :expanded="isExpanded"
        :icon="PanelLeft"
        :page="false"
        @click="toggleExpanded"
      />

      <div class="flex flex-col gap-0 w-full">
        <GroupCreateMenu
          sidebar
          :group-id="contextGroupId"
          :expanded="isExpanded"
        />

        <AppSidebarButton
          :label="t('search.title')"
          :shortcut="['ctrl', 'k']"
          :expanded="isExpanded"
          :icon="Search"
          :page="false"
          @click="searchModal.open()"
        />
      </div>

      <div class="flex flex-col gap-0 w-full">
        <AppSidebarButton
          :label="t('home.title')"
          :expanded="isExpanded"
          :active="$route.name === 'group-home'"
          :icon="House"
          :to="groupPageRoute('group-home')"
        />

        <AppSidebarButton
          :label="t('tasks.list.title')"
          :expanded="isExpanded"
          :active="$route.meta.navItem === 'group-tasks'"
          :icon="ListTodo"
          :to="groupPageRoute('group-tasks')"
        />

        <AppSidebarButton
          :label="t('schedule.title')"
          :expanded="isExpanded"
          :active="$route.meta.navItem === 'group-schedule'"
          :icon="CalendarDays"
          :to="groupPageRoute('group-schedule')"
        />

        <AppSidebarButton
          :label="t('notes.library.title')"
          :expanded="isExpanded"
          :active="$route.meta.navItem === 'group-notes'"
          :icon="NotebookText"
          :to="groupPageRoute('group-notes')"
        />

        <AppSidebarButton
          v-if="contextGroupId"
          :label="t('groups.settings.title')"
          :expanded="isExpanded"
          :active="$route.name === 'group-admin'"
          :icon="Settings"
          :to="groupPageRoute('group-admin')"
        />
      </div>

      <div class="flex flex-col gap-0 w-full">
        <AppSidebarButton
          :label="t('groups.list.title')"
          :expanded="isExpanded"
          :active="$route.name === 'groups'"
          :icon="UsersRound"
          :to="{ name: 'groups' }"
        />

        <AppSidebarSection
          v-if="isSuperadmin"
          :label="t('admin.title')"
          :icon="Star"
          :pages="adminPages"
          :active-page-id="activeAdminTab"
          :open="isInAdminArea"
          :expanded="isExpanded"
          :to="{ name: 'super-admin' }"
          @select="selectAdminTab"
        />
      </div>
    </div>

    <AccountMenu
      v-if="user"
      class="w-full"
      :email="user.email"
      :user-data="user"
      :expanded="isExpanded"
      @logout="performLogout"
    />
  </aside>
</template>
