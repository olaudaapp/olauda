import { computed, type Component, type ComputedRef, type Ref } from 'vue';
import {
  useRouter,
  type RouteLocationRaw,
  type RouteRecordName,
} from 'vue-router';
import { useI18n } from 'vue-i18n';
import {
  ArrowLeftRight,
  Blocks,
  Clock,
  Columns2,
  Table,
  Home,
  ListTodo,
  CalendarDays,
  Database,
  Megaphone,
  UsersRound,
  Settings,
  Cog,
  Key,
  Library,
  Star,
  Flag,
  Building2,
  UserRoundPlus,
  UserRoundCog,
  UserRound,
  Plus,
  Filter,
  SunMoon,
  Languages,
  LucideKeyRound,
  Shield,
  Trash2,
  LogOut,
  PanelLeft,
  ScanEye,
  ScrollText,
  Globe,
  Ban,
  Contrast,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
  Link2,
  MonitorSmartphone,
  GraduationCap,
  History,
  NotebookText,
} from '@lucide/vue';
import type { GroupCreateAction } from '@/modules/groups/composables/useGroupCreateActions';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupMenuActions } from '@/modules/groups/composables/useGroupMenuActions';
import { useLogout } from '@/modules/auth/composables/useLogout';
import { useGroupAction } from '@/modules/groups/composables/useGroupAction';
import { useIsSidebarViewport } from '@/common/composables/useViewport';
import { useAnnouncementFormModal } from '@/modules/announcements/stores/useAnnouncementFormModal';
import { useCreateGroupModal } from '@/modules/groups/stores/useCreateGroupModal';
import { useDeleteAccountModal } from '@/modules/account/stores/useDeleteAccountModal';
import { useAccountAction } from '@/modules/account/composables/useAccountAction';
import { useTaskFormModal } from '@/modules/tasks/stores/useTaskFormModal';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import { useSidebarStore } from '@/shell/stores/useSidebarStore';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { passkeyIcon } from '@/modules/auth/utils/passkeyIcon';
import type { PermissionKey } from '@/modules/groups/types';
import type {
  SearchItem,
  SearchSection,
  SearchView,
} from '@/modules/search/types';
import { languageFollowsDevice } from '@/i18n';
import { useContentSearchItems } from './useContentSearchItems';
import type { useRecentSearches } from './useRecentSearches';

type Command = SearchItem & { available?: boolean };

const isAvailable = (command: Command) => command.available ?? true;

/** Before typing on touch; more would not fit above the on-screen keyboard. */
const LISTED_ITEMS = 6;

/** A page of a settings page, opened by the route's `tab` and `subTab`. */
interface SettingsPage {
  tab: string;
  subTab?: string;
  /** The translation key of its title. */
  label: string;
  icon: Component;
}

interface GroupSettingsPage extends SettingsPage {
  /** Left out for members without it, like the page's own link. */
  permission?: PermissionKey;
}

const GROUP_SETTINGS_PAGES: GroupSettingsPage[] = [
  { tab: 'general', label: 'groups.settings.general.title', icon: Cog },
  {
    tab: 'general',
    subTab: 'type',
    label: 'groups.settings.type.title',
    icon: GraduationCap,
  },
  {
    tab: 'general',
    subTab: 'region',
    label: 'groups.settings.region.title',
    icon: Globe,
  },
  { tab: 'members', label: 'groups.members.title', icon: UsersRound },
  {
    tab: 'members',
    subTab: 'banned',
    label: 'groups.members.banned.title',
    icon: Ban,
    permission: 'moderate_members',
  },
  { tab: 'permissions', label: 'groups.permissions.title', icon: Key },
  { tab: 'schedule', label: 'schedule.title', icon: CalendarDays },
  {
    tab: 'schedule',
    subTab: 'lessons',
    label: 'schedule.editor.lessons',
    icon: Table,
  },
  {
    tab: 'schedule',
    subTab: 'setup',
    label: 'schedule.config.title',
    icon: Clock,
  },
  {
    tab: 'schedule',
    subTab: 'ab-weeks',
    label: 'schedule.ab_weeks.title',
    icon: Columns2,
    permission: 'edit_schedule',
  },
  {
    tab: 'schedule',
    subTab: 'changes',
    label: 'schedule.changes.title',
    icon: ArrowLeftRight,
  },
  { tab: 'subjects', label: 'courses.subject_list.title', icon: Library },
  { tab: 'announcements', label: 'announcements.title', icon: Megaphone },
];

const ACCOUNT_SETTINGS_PAGES: SettingsPage[] = [
  // Holds only the language, which the native apps take from the device.
  ...(languageFollowsDevice
    ? []
    : [{ tab: 'general', label: 'account.settings.general.title', icon: Cog }]),
  {
    tab: 'appearance',
    label: 'account.settings.appearance.title',
    icon: Contrast,
  },
  { tab: 'home', label: 'account.settings.home.title', icon: Home },
  { tab: 'tasks', label: 'account.settings.tasks.title', icon: ListTodo },
  {
    tab: 'security',
    subTab: 'password',
    label: 'account.password.title',
    icon: LucideKeyRound,
  },
  {
    tab: 'security',
    subTab: 'passkeys',
    label: 'account.passkeys.title',
    icon: passkeyIcon,
  },
  {
    tab: 'security',
    subTab: 'two-factor',
    label: 'account.two_factor.title',
    icon: ShieldCheck,
  },
  {
    tab: 'security',
    subTab: 'connected-accounts',
    label: 'account.connected_accounts.title',
    icon: Link2,
  },
  {
    tab: 'security',
    subTab: 'ai-assistants',
    label: 'account.ai_assistants.title',
    icon: Blocks,
  },
  {
    tab: 'security',
    subTab: 'sessions',
    label: 'account.sessions.title',
    icon: MonitorSmartphone,
  },
];

const settingsPageId = (prefix: string, { tab, subTab }: SettingsPage) =>
  [prefix, tab, subTab].filter(Boolean).join('-');

const settingsPageParams = ({
  tab,
  subTab,
}: SettingsPage): Record<string, string> =>
  subTab ? { tab, subTab } : { tab };

/**
 * The search's full list: once `searching`, every page and app-wide action the
 * user may reach and the content it finds. Before that, a keyboard is
 * `launching` pages and actions. On touch the tab bar and the menus lead to
 * those, so `browsing` lists the recent searches instead, or while there are
 * none, the tasks due next.
 */
export function useRootSearchView(
  {
    searching,
    launching,
    browsing,
  }: Record<'searching' | 'launching' | 'browsing', Readonly<Ref<boolean>>>,
  createActions: ComputedRef<GroupCreateAction[]>,
  { recentSearches, clear }: ReturnType<typeof useRecentSearches>,
): ComputedRef<SearchView> {
  const { t } = useI18n();
  const router = useRouter();
  const {
    activeGroupId,
    userGroups,
    findGroup,
    checkPermission,
    canInAnyGroup,
  } = useGroups();
  const { withGroup, canStartAction } = useGroupAction();
  const { inviteMembers } = useGroupMenuActions();
  const performLogout = useLogout();
  const hasSidebar = useIsSidebarViewport();
  const userStore = useUserStore();
  const sidebarStore = useSidebarStore();
  const taskFormModal = useTaskFormModal();
  const noteFormModal = useNoteFormModal();
  const announcementFormModal = useAnnouncementFormModal();
  const createGroupModal = useCreateGroupModal();
  const deleteAccountModal = useDeleteAccountModal();
  const accountAction = useAccountAction();
  const content = useContentSearchItems(searching, browsing, recentSearches);

  const navigate = (to: RouteLocationRaw) => router.push(to);

  function navigateInGroup(
    name: RouteRecordName,
    params: Record<string, string> = {},
  ) {
    withGroup(
      (groupId) => void navigate({ name, params: { groupId, ...params } }),
    );
  }

  const pages = computed<Command[]>(() => {
    const inGroup = !!activeGroupId.value;

    return [
      {
        id: 'home',
        label: t('home.title'),
        description: t('home.description'),
        kind: 'link',
        icon: Home,
        run: () => navigateInGroup('group-home'),
        unsaved: true,
      },
      {
        id: 'tasks',
        label: t('tasks.list.title'),
        description: t('tasks.list.description'),
        kind: 'link',
        icon: ListTodo,
        run: () => navigateInGroup('group-tasks'),
        unsaved: true,
      },
      {
        id: 'schedule',
        label: t('schedule.title'),
        description: t('schedule.description'),
        kind: 'link',
        icon: CalendarDays,
        run: () => navigateInGroup('group-schedule'),
        unsaved: true,
      },
      {
        id: 'notes',
        label: t('notes.library.title'),
        description: t('notes.library.description'),
        kind: 'link',
        icon: NotebookText,
        run: () => navigateInGroup('group-notes'),
        unsaved: true,
      },
      {
        id: 'recap',
        label: t('recap.title'),
        description: t('recap.description'),
        kind: 'link',
        icon: History,
        run: () => navigateInGroup('group-recap'),
        searchOnly: true,
      },
      {
        id: 'admin',
        label: t('groups.settings.title'),
        description: t('groups.settings.description'),
        kind: 'link',
        icon: Settings,
        run: () => navigateInGroup('group-admin'),
        available: inGroup,
        searchOnly: true,
      },
      ...GROUP_SETTINGS_PAGES.map((page): Command => ({
        id: settingsPageId('group-settings', page),
        label: t(page.label),
        parent: t('groups.settings.title'),
        kind: 'link',
        icon: page.icon,
        run: () => navigateInGroup('group-admin', settingsPageParams(page)),
        available:
          inGroup && (!page.permission || checkPermission(page.permission)),
        searchOnly: true,
      })),
      {
        id: 'superadmin',
        label: t('admin.title'),
        description: t('admin.description'),
        kind: 'link',
        icon: Star,
        run: () => navigate({ name: 'super-admin' }),
        available: userStore.isSuperadmin,
        searchOnly: true,
      },
      {
        id: 'superadmin-users',
        label: t('admin.users.title'),
        description: t('admin.users.description'),
        parent: t('admin.title'),
        kind: 'link',
        icon: UsersRound,
        run: () => navigate({ name: 'admin-users' }),
        available: userStore.isSuperadmin,
        searchOnly: true,
      },
      {
        id: 'superadmin-log',
        label: t('admin.log.title'),
        description: t('admin.log.description'),
        parent: t('admin.title'),
        kind: 'link',
        icon: ScrollText,
        run: () => navigate({ name: 'admin-log' }),
        available: userStore.isSuperadmin,
        searchOnly: true,
      },
      {
        id: 'superadmin-reports',
        label: t('admin.reports.title'),
        description: t('admin.reports.description'),
        parent: t('admin.title'),
        kind: 'link',
        icon: Flag,
        run: () => navigate({ name: 'admin-reports' }),
        available: userStore.isSuperadmin,
        searchOnly: true,
      },
      {
        id: 'superadmin-media-review',
        label: t('admin.media_review.title'),
        description: t('admin.media_review.description'),
        parent: t('admin.title'),
        kind: 'link',
        icon: ScanEye,
        run: () => navigate({ name: 'admin-media-review' }),
        available: userStore.isSuperadmin,
        searchOnly: true,
      },
      {
        id: 'superadmin-databases',
        label: t('admin.databases.title'),
        description: t('admin.databases.description'),
        parent: t('admin.title'),
        kind: 'link',
        icon: Database,
        run: () => navigate({ name: 'admin-databases' }),
        available: userStore.isSuperadmin,
        searchOnly: true,
      },
      {
        id: 'superadmin-security',
        label: t('admin.security.title'),
        description: t('admin.security.description'),
        parent: t('admin.title'),
        kind: 'link',
        icon: ShieldAlert,
        run: () => navigate({ name: 'admin-security' }),
        available: userStore.isSuperadmin,
        searchOnly: true,
      },
      {
        id: 'superadmin-network-blocks',
        label: t('admin.network_blocks.title'),
        description: t('admin.network_blocks.description'),
        parent: t('admin.title'),
        kind: 'link',
        icon: ShieldBan,
        run: () => navigate({ name: 'admin-network-blocks' }),
        available: userStore.isSuperadmin,
        searchOnly: true,
      },
      {
        id: 'superadmin-groups',
        label: t('admin.groups.title'),
        description: t('admin.groups.description'),
        parent: t('admin.title'),
        kind: 'link',
        icon: Building2,
        run: () => navigate({ name: 'admin-groups' }),
        available: userStore.isSuperadmin,
        searchOnly: true,
      },
      {
        id: 'groups',
        label: t('groups.list.title'),
        description: t('groups.list.description'),
        kind: 'link',
        icon: UsersRound,
        run: () => navigate({ name: 'groups' }),
        searchOnly: true,
      },
      {
        id: 'account-settings',
        label: t('account.settings.title'),
        description: t('account.settings.description'),
        kind: 'link',
        icon: UserRoundCog,
        run: () => navigate({ name: 'account-settings' }),
        searchOnly: true,
      },
      {
        id: 'security',
        label: t('account.settings.security.title'),
        description: t('account.settings.security.description'),
        parent: t('account.settings.title'),
        kind: 'link',
        icon: Shield,
        run: () =>
          navigate({ name: 'account-settings', params: { tab: 'security' } }),
        searchOnly: true,
      },
      {
        id: 'account',
        label: t('account.settings.account.title'),
        description: t('account.settings.account.description'),
        parent: t('account.settings.title'),
        kind: 'link',
        icon: UserRound,
        run: () =>
          navigate({ name: 'account-settings', params: { tab: 'account' } }),
        searchOnly: true,
      },
      ...ACCOUNT_SETTINGS_PAGES.map((page): Command => ({
        id: settingsPageId('account-settings', page),
        label: t(page.label),
        parent: t('account.settings.title'),
        kind: 'link',
        icon: page.icon,
        run: () =>
          navigate({
            name: 'account-settings',
            params: settingsPageParams(page),
          }),
        searchOnly: true,
      })),
    ];
  });

  const actions = computed<Command[]>(() => {
    const groupId = activeGroupId.value;
    const choices = launching.value ? createActions.value : [];
    const single = choices.length === 1 ? choices[0] : undefined;

    return [
      {
        id: 'toggle-sidebar',
        label: t('shell.sidebar.actions.toggle'),
        description: t('search.descriptions.toggle_sidebar'),
        kind: 'action',
        icon: PanelLeft,
        shortcut: ['ctrl', 'shift', 'd'],
        run: sidebarStore.toggle,
        available: hasSidebar.value,
        searchOnly: true,
      },
      {
        id: 'add',
        kind: 'action',
        label: t('common.actions.add'),
        icon: Plus,
        ...(single ? { run: single.run } : { opens: 'add' as const }),
        available: choices.length > 0,
      },
      {
        id: 'create-entry',
        label: t('tasks.actions.create'),
        description: t('search.descriptions.create_task'),
        kind: 'action',
        icon: ListTodo,
        shortcut: ['alt', 'n'],
        run: () => withGroup((id) => taskFormModal.openNew(id), 'create_items'),
        available: !launching.value && canStartAction('create_items'),
      },
      {
        id: 'create-note',
        label: t('notes.actions.create'),
        description: t('search.descriptions.create_note'),
        kind: 'action',
        icon: NotebookText,
        shortcut: ['alt', 'm'],
        run: () => withGroup((id) => noteFormModal.openNew(id), 'create_notes'),
        available: !launching.value && canStartAction('create_notes'),
      },
      {
        id: 'create-announcement',
        label: t('announcements.actions.create'),
        description: t('search.descriptions.create_announcement'),
        kind: 'action',
        icon: Megaphone,
        shortcut: ['alt', 'a'],
        run: () =>
          withGroup(
            (id) => announcementFormModal.openFor(id),
            'manage_announcements',
          ),
        available: canInAnyGroup('manage_announcements'),
        searchOnly: true,
      },
      {
        id: 'switch-group',
        label: t('groups.actions.switch'),
        description: t('search.descriptions.switch_group'),
        kind: 'action',
        icon: UsersRound,
        opens: 'group',
        available: userGroups.value.length > 1,
      },
      {
        id: 'invite-member',
        label: t('groups.actions.invite'),
        description: t('search.descriptions.invite'),
        kind: 'action',
        icon: UserRoundPlus,
        run: () => groupId && inviteMembers(groupId),
        available: !!groupId && checkPermission('invite_members'),
        searchOnly: true,
      },
      {
        id: 'create-group',
        label: t('groups.actions.create'),
        description: t('search.descriptions.create_group'),
        kind: 'action',
        icon: Plus,
        run: () => createGroupModal.open(),
        searchOnly: true,
      },
      {
        id: 'edit-courses',
        label: t('courses.my_courses.title'),
        description: t('search.descriptions.edit_courses'),
        kind: 'action',
        icon: GraduationCap,
        run: () => navigateInGroup('group-admin', { tab: 'courses' }),
        available: !!groupId,
        searchOnly: true,
      },
      {
        id: 'change-personalization',
        label: t('account.settings.personalization.label'),
        description: t('search.descriptions.personalization'),
        kind: 'action',
        icon: Filter,
        opens: 'personalization',
        available: !!groupId && findGroup(groupId)?.courseSetup === 'done',
        searchOnly: true,
      },
      {
        id: 'change-theme',
        label: t('account.settings.theme.label'),
        description: t('search.descriptions.theme'),
        kind: 'action',
        icon: SunMoon,
        opens: 'theme',
        searchOnly: true,
      },
      {
        id: 'change-language',
        label: t('account.settings.language'),
        description: t('search.descriptions.language'),
        kind: 'action',
        icon: Languages,
        opens: 'language',
        available: !languageFollowsDevice,
        searchOnly: true,
      },
      {
        id: 'change-password',
        label: userStore.hasPassword
          ? t('account.actions.change_password')
          : t('account.actions.set_password'),
        description: userStore.hasPassword
          ? t('search.descriptions.change_password')
          : t('search.descriptions.set_password'),
        kind: 'action',
        icon: LucideKeyRound,
        run: () => void accountAction.run('password'),
        searchOnly: true,
      },
      {
        id: 'delete-account',
        label: t('account.actions.delete'),
        description: t('search.descriptions.delete_account'),
        kind: 'action',
        icon: Trash2,
        run: () => deleteAccountModal.open(),
        searchOnly: true,
        unsaved: true,
      },
      {
        id: 'logout',
        label: t('auth.actions.sign_out'),
        description: t('search.descriptions.sign_out'),
        kind: 'action',
        icon: LogOut,
        run: performLogout,
        searchOnly: true,
        unsaved: true,
      },
    ];
  });

  const recentItems = computed<SearchItem[]>(() => {
    const items: SearchItem[] = [
      ...pages.value.filter(isAvailable),
      ...actions.value.filter(isAvailable),
      ...content.items.value,
    ];
    const byId = new Map(items.map((item) => [item.id, item]));
    return recentSearches.value.flatMap(({ id }) => byId.get(id) ?? []);
  });

  // Waits for all it lists, so no row pushes another aside as it arrives.
  const browsedSection = computed<SearchSection>(() => {
    if (content.loading.value) return { items: [] };
    const [title, items] = recentItems.value.length
      ? [t('search.palette.recent'), recentItems.value]
      : [t('search.palette.upcoming'), content.upcoming.value];
    return {
      title,
      items: items
        .slice(0, LISTED_ITEMS)
        .map((item) => ({ ...item, searchOnly: false })),
    };
  });

  const sections = computed<SearchSection[]>(() => {
    if (browsing.value) return [browsedSection.value];
    const pageSection = {
      title: t('search.palette.pages'),
      items: pages.value.filter(isAvailable),
    };
    const actionSection = {
      title: t('search.palette.actions'),
      items: actions.value.filter(isAvailable),
    };
    return launching.value
      ? [actionSection, pageSection]
      : [pageSection, actionSection, { items: content.items.value }];
  });

  return computed(() => ({
    title: t('search.palette.title'),
    placeholder: t('search.palette.placeholder'),
    resultsTitle: t('search.palette.results'),
    loading: content.loading.value,
    sections: sections.value,
    clear:
      browsing.value && !content.loading.value && recentItems.value.length
        ? clear
        : undefined,
  }));
}
