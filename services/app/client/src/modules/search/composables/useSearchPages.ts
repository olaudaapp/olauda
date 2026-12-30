import { computed, type Component, type ComputedRef } from 'vue';
import {
  useRouter,
  type RouteLocationRaw,
  type RouteRecordName,
} from 'vue-router';
import { useI18n } from 'vue-i18n';
import {
  CalendarDays,
  History,
  Home,
  ListTodo,
  NotebookText,
  Settings,
  UserRoundCog,
  UsersRound,
} from '@lucide/vue';
import type { SettingsPage } from '@/common/types';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { ACCOUNT_SETTINGS_PAGES } from '@/modules/account/utils/settingsPages';
import { ADMIN_PAGES } from '@/modules/admin/utils/adminPages';
import { useGroupAction } from '@/modules/groups/composables/useGroupAction';
import { useGroups } from '@/modules/groups/composables/useGroups';
import {
  GROUP_SETTINGS_PAGES,
  settingsPageLabel,
} from '@/modules/groups/utils/settingsPages';
import type { SearchItem } from '@/modules/search/types';

interface ListedPage {
  id: string;
  route: RouteRecordName;
  /** The translation keys of its texts. */
  label: string;
  description: string;
  icon: Component;
}

/** What the tab bar and the sidebar lead to. */
const GROUP_PAGES: readonly ListedPage[] = [
  {
    id: 'home',
    route: 'group-home',
    label: 'home.title',
    description: 'home.description',
    icon: Home,
  },
  {
    id: 'tasks',
    route: 'group-tasks',
    label: 'tasks.list.title',
    description: 'tasks.list.description',
    icon: ListTodo,
  },
  {
    id: 'schedule',
    route: 'group-schedule',
    label: 'schedule.title',
    description: 'schedule.description',
    icon: CalendarDays,
  },
  {
    id: 'notes',
    route: 'group-notes',
    label: 'notes.library.title',
    description: 'notes.library.description',
    icon: NotebookText,
  },
];

const settingsPageId = (prefix: string, { tab, subTab }: SettingsPage) =>
  [prefix, tab, subTab].filter(Boolean).join('-');

const settingsPageParams = ({
  tab,
  subTab,
}: SettingsPage): Record<string, string> =>
  subTab ? { tab, subTab } : { tab };

/** Every page the user may open, which the search leads to. */
export function useSearchPages(): ComputedRef<SearchItem[]> {
  const { t } = useI18n();
  const router = useRouter();
  const { activeGroup, checkPermission } = useGroups();
  const { withGroup } = useGroupAction();
  const userStore = useUserStore();

  const open = (to: RouteLocationRaw) => router.push(to);

  function openInGroup(
    name: RouteRecordName,
    params: Record<string, string> = {},
  ) {
    withGroup((groupId) => void open({ name, params: { groupId, ...params } }));
  }

  const textsOf = ({
    label,
    description,
  }: {
    label: string;
    description?: string;
  }) => ({
    label: t(label),
    description: description ? t(description) : undefined,
  });

  const groupSettings = computed<SearchItem[]>(() => {
    const group = activeGroup.value;
    if (!group) return [];

    const pages = GROUP_SETTINGS_PAGES.filter(
      ({ tab, permission }) =>
        // The member's own courses are offered as an action.
        tab !== 'courses' && (!permission || checkPermission(permission)),
    );
    return [
      {
        id: 'admin',
        label: t('groups.settings.title'),
        description: t('groups.settings.description'),
        kind: 'link',
        icon: Settings,
        run: () => openInGroup('group-admin'),
        searchOnly: true,
      },
      ...pages.map((page): SearchItem => ({
        id: settingsPageId('group-settings', page),
        label: t(settingsPageLabel(page, group)),
        parent: t('groups.settings.title'),
        kind: 'link',
        icon: page.icon,
        run: () => openInGroup('group-admin', settingsPageParams(page)),
        searchOnly: true,
      })),
    ];
  });

  // In English like the pages themselves, whatever the app's language.
  const admin = computed<SearchItem[]>(() =>
    userStore.isSuperadmin
      ? Object.entries(ADMIN_PAGES).map(
          ([id, { label, description, icon, route }]): SearchItem => ({
            id: `superadmin-${id}`,
            label,
            description,
            parent: t('groups.roles.superadmin'),
            kind: 'link',
            icon,
            run: () => open({ name: route }),
            searchOnly: true,
          }),
        )
      : [],
  );

  return computed(() => [
    ...GROUP_PAGES.map((page): SearchItem => ({
      id: page.id,
      ...textsOf(page),
      kind: 'link',
      icon: page.icon,
      run: () => openInGroup(page.route),
      unsaved: true,
    })),
    {
      id: 'recap',
      label: t('recap.title'),
      description: t('recap.description'),
      kind: 'link',
      icon: History,
      run: () => openInGroup('group-recap'),
      searchOnly: true,
    },
    ...groupSettings.value,
    ...admin.value,
    {
      id: 'groups',
      label: t('groups.list.title'),
      description: t('groups.list.description'),
      kind: 'link',
      icon: UsersRound,
      run: () => open({ name: 'groups' }),
      searchOnly: true,
    },
    {
      id: 'account-settings',
      label: t('account.settings.title'),
      description: t('account.settings.description'),
      kind: 'link',
      icon: UserRoundCog,
      run: () => open({ name: 'account-settings' }),
      searchOnly: true,
    },
    ...ACCOUNT_SETTINGS_PAGES.map((page): SearchItem => ({
      id: settingsPageId('account-settings', page),
      ...textsOf(page),
      parent: t('account.settings.title'),
      kind: 'link',
      icon: page.icon,
      run: () =>
        open({ name: 'account-settings', params: settingsPageParams(page) }),
      searchOnly: true,
    })),
  ]);
}
