<script setup lang="ts">
import { computed, nextTick, useTemplateRef } from 'vue';
import { storeToRefs } from 'pinia';
import { useI18n } from 'vue-i18n';
import {
  CalendarDays,
  Home,
  ListTodo,
  NotebookText,
  PanelLeft,
  Search,
} from '@lucide/vue';
import { useScrollFade } from '@/common/composables/useScrollFade';
import { shortcutText } from '@/common/utils/shortcutLabel';
import AccountMenu from '@/modules/account/components/AccountMenu.vue';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useAdminNav } from '@/modules/admin/composables/useAdminNav';
import { useLogout } from '@/modules/auth/composables/useLogout';
import { useGroupAction } from '@/modules/groups/composables/useGroupAction';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useSearchModal } from '@/modules/search/stores/useSearchModal';
import { useDestination } from '@/shell/composables/useDestination';
import { useSidebarMotion } from '@/shell/composables/useSidebarMotion';
import { useSidebarPages } from '@/shell/composables/useSidebarPages';
import { useSidebarStore } from '@/shell/stores/useSidebarStore';
import { BESIDE_SIDEBAR_OFFSET } from '@/shell/utils/sidebarOffset';
import AppLogo from './AppLogo.vue';
import AppSidebarGroup from './AppSidebarGroup.vue';
import AppSidebarList, { type SidebarEntry } from './AppSidebarList.vue';
import AppSidebarPages from './AppSidebarPages.vue';
import AppSidebarRow from './AppSidebarRow.vue';
import AppSidebarSection from './AppSidebarSection.vue';

const TOGGLE_SHORTCUT = ['ctrl', 'shift', 'd'];
const SEARCH_SHORTCUT = ['ctrl', 'k'];

const { t } = useI18n();
const performLogout = useLogout();
const { user, isSuperadmin } = storeToRefs(useUserStore());
const { contextGroupId, findGroup } = useGroups();
const { groupPageRoute } = useGroupAction();
const searchModal = useSearchModal();

const sidebarStore = useSidebarStore();
const { expanded } = storeToRefs(sidebarStore);
const root = useTemplateRef('root');
const { moving } = useSidebarMotion(root, expanded);
/** Whether any of what only the open sidebar shows is on screen. */
const showsPages = computed(() => expanded.value || moving.value);

const group = computed(() => findGroup(contextGroupId.value));
const { openTaskCount, pinned, recent, loaded } = useSidebarPages(
  contextGroupId,
  expanded,
);

const TAB_NAMES = [
  'group-home',
  'group-tasks',
  'group-schedule',
  'group-notes',
];
const tabs = computed<SidebarEntry[]>(() =>
  [
    { id: 'group-home', label: t('home.title'), icon: Home },
    { id: 'group-tasks', label: t('tasks.list.title'), icon: ListTodo },
    { id: 'group-schedule', label: t('schedule.title'), icon: CalendarDays },
    { id: 'group-notes', label: t('notes.library.title'), icon: NotebookText },
  ].map((tab) => ({ ...tab, to: groupPageRoute(tab.id) })),
);

const { navItems: adminNavItems } = useAdminNav();
const adminEntries = computed<SidebarEntry[]>(() =>
  adminNavItems.value.map(({ id, label, icon, name }) => ({
    id,
    label,
    icon,
    to: { name },
  })),
);

const destination = useDestination();
const activeTab = computed(() => {
  const { meta, name } = destination.value;
  const id = String(meta.navItem ?? name);
  return TAB_NAMES.includes(id) ? id : null;
});
const activeAdminTab = computed(() => destination.value.meta.adminTab ?? null);

const collapseButton = useTemplateRef('collapseButton');
const expandButton = useTemplateRef('expandButton');

/**
 * The button pressed goes away with the change, so with the keyboard, focus
 * moves on to the one that undoes it.
 */
async function toggle() {
  const byKeyboard = !!document.activeElement?.matches(':focus-visible');
  sidebarStore.toggle();
  if (!byKeyboard) return;
  await nextTick();
  const next = expanded.value ? collapseButton.value : expandButton.value;
  next?.focus({ preventScroll: true });
}

const scroller = useTemplateRef('scroller');
const { fadeMask, onScroll } = useScrollFade(scroller, {
  relayout: [showsPages, loaded, pinned, recent],
});

const groupSwitcher = useTemplateRef('groupSwitcher');
defineExpose({
  groupButton: computed(() => groupSwitcher.value?.trigger ?? null),
});
</script>

<template>
  <aside
    ref="root"
    :data-moving="moving || undefined"
    class="sidebar-column sticky top-0 z-(--z-header) h-dvh shrink-0 p-2 pt-[max(--spacing(2),env(safe-area-inset-top))] pr-0"
  >
    <div class="sidebar-panel flex h-full flex-col p-2">
      <div class="relative mb-3 flex h-10 shrink-0">
        <AppSidebarGroup
          v-if="group"
          ref="groupSwitcher"
          :group="group"
          :expanded="expanded"
          :tabs="TAB_NAMES"
        />
        <RouterLink
          v-else
          :to="{ name: 'groups' }"
          class="sidebar-group flex h-10 items-center overflow-hidden rounded-full p-1.5 text-on-ghost"
        >
          <AppLogo aria-hidden="true" class="size-7 shrink-0" />
          <span
            class="sidebar-label ml-2 shrink-0 font-logo text-lg/5 font-bold"
            >Olauda</span
          >
        </RouterLink>

        <BaseTooltip
          :content="t('shell.sidebar.actions.collapse')"
          :shortcut="TOGGLE_SHORTCUT"
          :disabled="!expanded"
          placement="right"
          :offset="BESIDE_SIDEBAR_OFFSET"
          class="absolute top-0 left-50"
        >
          <button
            ref="collapseButton"
            type="button"
            :aria-label="t('shell.sidebar.actions.collapse')"
            aria-expanded="true"
            :inert="!expanded"
            class="sidebar-label flex size-10 cursor-pointer items-center justify-center rounded-full text-on-ghost-muted transition-hover hover:bg-ghost-hover hover:text-on-ghost press:bg-ghost-press"
            @click="toggle"
          >
            <PanelLeft :size="20" aria-hidden="true" />
          </button>
        </BaseTooltip>
      </div>

      <AppSidebarRow
        :label="t('search.title')"
        :icon="Search"
        :tooltip="!expanded"
        :shortcut="SEARCH_SHORTCUT"
        aria-haspopup="dialog"
        :class="{ 'bg-transparent!': searchModal.isOpen }"
        @click="searchModal.open()"
      >
        <template #trailing>
          <span aria-hidden="true">{{ shortcutText(SEARCH_SHORTCUT) }}</span>
        </template>
      </AppSidebarRow>

      <nav :aria-label="t('shell.tab_bar.label')" class="mt-3 shrink-0">
        <AppSidebarList
          :entries="tabs"
          :active-id="activeTab"
          :selection-elsewhere="activeAdminTab !== null"
          :tooltips="!expanded"
        >
          <template #trailing="{ entry }">
            <Transition name="dissolve">
              <span
                v-if="entry.id === 'group-tasks' && openTaskCount"
                class="block"
              >
                <BaseNumericText :value="openTaskCount" />
              </span>
            </Transition>
          </template>
        </AppSidebarList>
      </nav>

      <div
        ref="scroller"
        class="scrollbar-hide list-fade -mx-2 flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto px-2"
        :style="{ '--menu-fade-mask': fadeMask }"
        @scroll="onScroll"
      >
        <AppSidebarSection
          v-if="isSuperadmin"
          class="pt-3"
          :label="t('admin.title')"
          :entries="adminEntries"
          :active-id="activeAdminTab"
          :selection-elsewhere="activeTab !== null"
          :tooltips="!expanded"
        />

        <div
          v-show="showsPages"
          :inert="!expanded"
          class="sidebar-label shrink-0"
        >
          <!-- Fades as one, at its full width. -->
          <Transition name="dissolve" mode="out-in">
            <div
              v-if="loaded"
              :key="contextGroupId ?? undefined"
              class="[--sidebar-open:1]"
            >
              <AppSidebarPages
                :label="t('tasks.sections.pinned')"
                :pages="pinned"
              />
              <AppSidebarPages
                :label="t('shell.sidebar.recent')"
                :pages="recent"
              />
            </div>
          </Transition>
        </div>
      </div>

      <!-- Only the rail has it, so it stays an icon while the sidebar opens. -->
      <div
        class="sidebar-rail-row flex shrink-0 flex-col justify-end"
        :inert="expanded"
      >
        <BaseTooltip
          :content="t('shell.sidebar.actions.expand')"
          :shortcut="TOGGLE_SHORTCUT"
          :disabled="expanded"
          placement="right"
          :offset="BESIDE_SIDEBAR_OFFSET"
          class="flex w-fit"
        >
          <button
            ref="expandButton"
            type="button"
            :aria-label="t('shell.sidebar.actions.expand')"
            aria-expanded="false"
            class="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-on-ghost-muted transition-hover hover:bg-ghost-hover hover:text-on-ghost press:bg-ghost-press"
            @click="toggle"
          >
            <PanelLeft :size="20" aria-hidden="true" />
          </button>
        </BaseTooltip>
      </div>

      <AccountMenu
        v-if="user"
        class="sidebar-row mt-1 shrink-0"
        :email="user.email"
        :user-data="user"
        @logout="performLogout"
      />
    </div>
  </aside>
</template>
