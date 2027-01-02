import { computed, type ComputedRef, type Ref } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useIsSidebarViewport } from '@/common/composables/useViewport';
import {
  AnnouncementIcon,
  CourseIcon,
  DeleteIcon,
  GroupIcon,
  InviteIcon,
  LanguageIcon,
  NoteIcon,
  PasswordIcon,
  PlusIcon,
  SidebarIcon,
  SignOutIcon,
  TaskIcon,
  ThemeIcon,
} from '@/common/icons';
import { languageFollowsDevice } from '@/i18n';
import { useAccountAction } from '@/modules/account/composables/useAccountAction';
import { useDeleteAccountModal } from '@/modules/account/stores/useDeleteAccountModal';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useAnnouncementFormModal } from '@/modules/announcements/stores/useAnnouncementFormModal';
import { useLogout } from '@/modules/auth/composables/useLogout';
import { useHasCourses } from '@/modules/courses/composables/useHasCourses';
import { useGroupAction } from '@/modules/groups/composables/useGroupAction';
import type { GroupCreateAction } from '@/modules/groups/composables/useGroupCreateActions';
import { useGroupMenuActions } from '@/modules/groups/composables/useGroupMenuActions';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useCreateGroupModal } from '@/modules/groups/stores/useCreateGroupModal';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import type { SearchItem } from '@/modules/search/types';
import { useTaskFormModal } from '@/modules/tasks/stores/useTaskFormModal';
import { useSidebarStore } from '@/shell/stores/useSidebarStore';

type Action = SearchItem & { available?: boolean };

/**
 * What the search can do from anywhere. While `launching`, what there is to
 * create is one action that opens the choice, or the only choice itself.
 */
export function useSearchActions(
  launching: Readonly<Ref<boolean>>,
  createActions: ComputedRef<GroupCreateAction[]>,
): ComputedRef<SearchItem[]> {
  const { t } = useI18n();
  const router = useRouter();
  const { activeGroupId, userGroups, checkPermission, canInAnyGroup } =
    useGroups();
  const { withGroup, canStartAction } = useGroupAction();
  const { inviteMembers } = useGroupMenuActions();
  const hasCourses = useHasCourses(activeGroupId);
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

  const actions = computed<Action[]>(() => {
    const groupId = activeGroupId.value;
    const choices = launching.value ? createActions.value : [];
    const single = choices.length === 1 ? choices[0] : undefined;

    return [
      {
        id: 'toggle-sidebar',
        label: t('shell.sidebar.actions.toggle'),
        description: t('search.descriptions.toggle_sidebar'),
        kind: 'action',
        icon: SidebarIcon,
        shortcut: ['ctrl', 'shift', 'd'],
        run: sidebarStore.toggle,
        available: hasSidebar.value,
        searchOnly: true,
      },
      {
        id: 'add',
        kind: 'action',
        label: t('common.actions.add'),
        icon: PlusIcon,
        ...(single ? { run: single.run } : { opens: 'add' as const }),
        available: choices.length > 0,
      },
      {
        id: 'create-entry',
        label: t('tasks.actions.create'),
        description: t('search.descriptions.create_task'),
        kind: 'action',
        icon: TaskIcon,
        shortcut: ['alt', 'n'],
        run: () => withGroup((id) => taskFormModal.openNew(id), 'create_items'),
        available: !launching.value && canStartAction('create_items'),
      },
      {
        id: 'create-note',
        label: t('notes.actions.create'),
        description: t('search.descriptions.create_note'),
        kind: 'action',
        icon: NoteIcon,
        shortcut: ['alt', 'm'],
        run: () => withGroup((id) => noteFormModal.openNew(id), 'create_notes'),
        available: !launching.value && canStartAction('create_notes'),
      },
      {
        id: 'create-announcement',
        label: t('announcements.actions.create'),
        description: t('search.descriptions.create_announcement'),
        kind: 'action',
        icon: AnnouncementIcon,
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
        icon: GroupIcon,
        opens: 'group',
        available: userGroups.value.length > 1,
      },
      {
        id: 'invite-member',
        label: t('groups.actions.invite'),
        description: t('search.descriptions.invite'),
        kind: 'action',
        icon: InviteIcon,
        run: () => groupId && inviteMembers(groupId),
        available: !!groupId && checkPermission('invite_members'),
        searchOnly: true,
      },
      {
        id: 'create-group',
        label: t('groups.actions.create'),
        description: t('search.descriptions.create_group'),
        kind: 'action',
        icon: GroupIcon,
        run: () => createGroupModal.open(),
        searchOnly: true,
      },
      {
        id: 'edit-courses',
        label: t('courses.my_courses.title'),
        description: t('search.descriptions.edit_courses'),
        kind: 'action',
        icon: CourseIcon,
        run: () =>
          withGroup(
            (id) =>
              void router.push({
                name: 'group-admin',
                params: { groupId: id, tab: 'courses' },
              }),
          ),
        available: !!groupId,
        searchOnly: true,
      },
      {
        id: 'change-personalization',
        label: t('account.settings.personalization.label'),
        description: t('search.descriptions.personalization'),
        kind: 'action',
        icon: CourseIcon,
        opens: 'personalization',
        available: hasCourses.value,
        searchOnly: true,
      },
      {
        id: 'change-theme',
        label: t('account.settings.theme.label'),
        description: t('search.descriptions.theme'),
        kind: 'action',
        icon: ThemeIcon,
        opens: 'theme',
        searchOnly: true,
      },
      {
        id: 'change-language',
        label: t('account.settings.language'),
        description: t('search.descriptions.language'),
        kind: 'action',
        icon: LanguageIcon,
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
        icon: PasswordIcon,
        run: () => void accountAction.run('password'),
        searchOnly: true,
      },
      {
        id: 'delete-account',
        label: t('account.actions.delete'),
        description: t('search.descriptions.delete_account'),
        kind: 'action',
        icon: DeleteIcon,
        run: () => deleteAccountModal.open(),
        searchOnly: true,
        unsaved: true,
      },
      {
        id: 'logout',
        label: t('auth.actions.sign_out'),
        description: t('search.descriptions.sign_out'),
        kind: 'action',
        icon: SignOutIcon,
        run: performLogout,
        searchOnly: true,
        unsaved: true,
      },
    ];
  });

  return computed(() =>
    actions.value.filter(({ available }) => available ?? true),
  );
}
