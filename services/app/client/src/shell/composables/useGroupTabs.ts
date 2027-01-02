import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import type { NavItem } from '@/common/components/BaseTabs.vue';
import { HomeIcon, NoteIcon, ScheduleIcon, TaskIcon } from '@/common/icons';
import { useGroupAction } from '@/modules/groups/composables/useGroupAction';
import { reselectTab } from './useTabReselect';

/** A tab of the group's tab bar; its id is the name of the route it opens. */
export interface GroupTab extends NavItem {
  /**
   * The iOS tab bar's SF Symbols, or images of the app's own in
   * ios/App/App/Assets.xcassets; the first one found is shown.
   */
  symbols: string[];
  selectedSymbols: string[];
}

/**
 * The group's tabs, which of them the page on screen belongs to, and opening
 * one, for the web's tab bar and the iOS app's system tab bar alike.
 */
export function useGroupTabs() {
  const { t } = useI18n();
  const route = useRoute();
  const router = useRouter();
  const { withGroup } = useGroupAction();

  const tabs = computed<GroupTab[]>(() => [
    {
      id: 'group-home',
      label: t('home.title'),
      icon: HomeIcon,
      // Apple Music's Home drawing, which no system symbol has.
      symbols: ['house.tab.fill'],
      selectedSymbols: ['house.tab.fill'],
    },
    {
      id: 'group-tasks',
      label: t('tasks.list.title'),
      icon: TaskIcon,
      symbols: ['checklist'],
      selectedSymbols: ['checklist'],
    },
    {
      id: 'group-schedule',
      label: t('schedule.short_title'),
      icon: ScheduleIcon,
      symbols: ['calendar'],
      selectedSymbols: ['calendar'],
    },
    {
      id: 'group-notes',
      label: t('notes.library.title'),
      icon: NoteIcon,
      // Book pages arrived with iOS 17.
      symbols: ['book.pages', 'book'],
      selectedSymbols: ['book.pages.fill', 'book.fill'],
    },
  ]);

  const routeTab = computed(() => {
    const current = route.meta.navItem ?? route.name;
    return tabs.value.find((tab) => tab.id === current)?.id ?? null;
  });

  /**
   * Opens tab `name` in the group shown last, and resolves whether it did.
   * Another tab opens at its top, like a native tab bar. Tapping the current
   * tab from a page inside it, e.g. an opened task, goes back to the tab's own
   * page, which restores its place; tapping it there returns that page to its
   * start.
   */
  function openTab(name: string): Promise<boolean> {
    if (route.name === name) {
      reselectTab(name);
      return Promise.resolve(true);
    }
    const isSwitchingTab = routeTab.value !== name;
    let opened = Promise.resolve(false);
    // Pages outside a group have no :groupId to inherit, so tabs pass it explicitly.
    withGroup((groupId) => {
      opened = router.push({ name, params: { groupId } }).then((failure) => {
        if (failure) return false;
        if (isSwitchingTab) window.scrollTo({ top: 0, behavior: 'instant' });
        return true;
      });
    });
    return opened;
  }

  return { tabs, routeTab, openTab };
}
