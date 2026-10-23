import { computed, type ComputedRef, type Ref } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useQuery } from '@tanstack/vue-query';
import { GraduationCap, Library, ListTodo, Lock, Megaphone } from '@lucide/vue';
import { formatDate } from '@/common/utils/formatDate';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useAnnouncementListModal } from '@/modules/announcements/stores/useAnnouncementListModal';
import { groupAnnouncementsQuery } from '@/modules/announcements/utils/announcementQueries';
import { subjectsQuery } from '@/modules/courses/utils/courseQueries';
import {
  courseOptionLabel,
  subjectLabel,
} from '@/modules/courses/utils/subjectLabels';
import { useGroupMemberRoles } from '@/modules/groups/composables/useGroupMemberRoles';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useOpenGroup } from '@/modules/groups/composables/useOpenGroup';
import { groupMembersQuery } from '@/modules/groups/utils/groupQueries';
import {
  groupMemberRoute,
  groupSubjectRoute,
} from '@/modules/groups/utils/routes';
import { formatDueDate } from '@/modules/tasks/utils/dueDate';
import { taskRoute } from '@/modules/tasks/utils/routes';
import { taskListQuery } from '@/modules/tasks/utils/taskQueries';
import { todosQuery } from '@/modules/todos/utils/todoQueries';
import type { SearchItem } from '@/modules/search/types';

/**
 * What the search finds besides pages and actions: the user's groups and
 * private tasks, and the tasks, members, subjects and announcements of the
 * group its group actions target. All of it is search-only, so nothing loads
 * before the user starts `searching`. A failed load leaves its kind out
 * silently: pages and actions still fill the search.
 */
export function useContentSearchItems(
  searching: Readonly<Ref<boolean>>,
): ComputedRef<SearchItem[]> {
  const i18n = useI18n();
  const t = i18n.t.bind(i18n);
  const te = i18n.te.bind(i18n);
  const router = useRouter();
  const { activeGroupId, contextGroupId, userGroups } = useGroups();
  const { openGroup } = useOpenGroup();
  const { roleLabels } = useGroupMemberRoles();
  const userStore = useUserStore();
  const announcementListModal = useAnnouncementListModal();

  const groupId = computed(() => contextGroupId.value ?? '');
  const loadsGroup = computed(() => searching.value && !!contextGroupId.value);

  // The task list's unfiltered view, so the two share one cache entry.
  const tasks = useQuery(
    computed(() => ({
      ...taskListQuery(groupId.value, {
        archived: false,
        hideChecked: false,
        personalized: userStore.user?.personalized ?? false,
      }),
      enabled: loadsGroup.value,
    })),
  );
  const members = useQuery(
    computed(() => ({
      ...groupMembersQuery(groupId.value),
      enabled: loadsGroup.value,
    })),
  );
  const subjects = useQuery(
    computed(() => ({
      ...subjectsQuery(groupId.value),
      enabled: loadsGroup.value,
    })),
  );
  const announcements = useQuery(
    computed(() => ({
      ...groupAnnouncementsQuery(groupId.value),
      enabled: loadsGroup.value,
    })),
  );
  const todos = useQuery(
    computed(() => ({ ...todosQuery(), enabled: searching.value })),
  );

  /** The announcements list shows those of the group on screen. */
  async function showAnnouncementsOf(targetGroupId: string) {
    if (activeGroupId.value !== targetGroupId) {
      await router.push({
        name: 'group-dashboard',
        params: { groupId: targetGroupId },
      });
    }
    if (activeGroupId.value === targetGroupId) announcementListModal.show();
  }

  const taskItems = computed<SearchItem[]>(() =>
    (tasks.data.value?.items ?? []).map((task) => ({
      id: `task-${task.id}`,
      label: task.title,
      parent: t('tasks.list.title'),
      description: [
        subjectLabel(task.subjectName, t, te),
        t(`tasks.types.${task.type}`),
        formatDueDate(new Date(task.dueDate), i18n.locale.value, 'short'),
      ].join(' • '),
      kind: 'link',
      icon: ListTodo,
      run: () => router.push(taskRoute(groupId.value, task.id)),
      searchOnly: true,
    })),
  );

  // Private tasks have no page of their own yet.
  const todoItems = computed<SearchItem[]>(() =>
    (todos.data.value ?? []).map((todo) => ({
      id: `todo-${todo.id}`,
      label: todo.title,
      parent: t('todos.title'),
      kind: 'link',
      icon: Lock,
      run: () => router.push({ name: 'private-todos' }),
      searchOnly: true,
    })),
  );

  const memberItems = computed<SearchItem[]>(() =>
    (members.data.value ?? []).map((member) => ({
      id: `member-${member.userId}`,
      label: member.generatedName,
      parent: t('groups.members.title'),
      description: roleLabels.value[member.role],
      kind: 'link',
      avatar: { name: member.generatedName },
      run: () => router.push(groupMemberRoute(groupId.value, member.userId)),
      searchOnly: true,
    })),
  );

  // A course opens the subject it belongs to, which lists it.
  const subjectItems = computed<SearchItem[]>(() =>
    (subjects.data.value ?? []).flatMap((subject): SearchItem[] => {
      const name = subjectLabel(subject.name, t, te);
      const open = () =>
        router.push(groupSubjectRoute(groupId.value, subject.id));
      return [
        {
          id: `subject-${subject.id}`,
          label: name,
          parent: t('courses.subject_list.title'),
          kind: 'link',
          icon: Library,
          run: open,
          searchOnly: true,
        },
        ...subject.courses.map((course): SearchItem => ({
          id: `course-${course.id}`,
          label: courseOptionLabel(course, t, te),
          parent: name,
          kind: 'link',
          icon: GraduationCap,
          run: open,
          searchOnly: true,
        })),
      ];
    }),
  );

  const groupItems = computed<SearchItem[]>(() =>
    userGroups.value.map((group) => ({
      id: `group-${group.id}`,
      label: group.name,
      parent: t('groups.list.title'),
      kind: 'link',
      avatar: { name: group.name, picture: group.avatarUrl },
      run: () => group.id !== activeGroupId.value && openGroup(group.id),
      searchOnly: true,
    })),
  );

  const announcementItems = computed<SearchItem[]>(() =>
    (announcements.data.value ?? []).map((announcement) => ({
      id: `announcement-${announcement.id}`,
      label: announcement.content,
      parent: t('announcements.title'),
      description: formatDate(announcement.createdAt),
      kind: 'link',
      icon: Megaphone,
      run: () => showAnnouncementsOf(groupId.value),
      searchOnly: true,
    })),
  );

  return computed(() => [
    ...taskItems.value,
    ...todoItems.value,
    ...memberItems.value,
    ...subjectItems.value,
    ...groupItems.value,
    ...announcementItems.value,
  ]);
}
