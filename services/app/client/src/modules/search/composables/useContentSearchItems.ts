import { computed, type Component, type Ref } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useQuery } from '@tanstack/vue-query';
import {
  Archive,
  GraduationCap,
  Library,
  ListTodo,
  Megaphone,
  NotebookText,
} from '@lucide/vue';
import { formatDate } from '@/common/utils/formatDate';
import { useAnnouncementListModal } from '@/modules/announcements/stores/useAnnouncementListModal';
import { groupAnnouncementsQuery } from '@/modules/announcements/utils/announcementQueries';
import { subjectsQuery } from '@/modules/courses/utils/courseQueries';
import {
  courseOptionLabel,
  formatSubjectDisplay,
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
import type { Task } from '@/modules/tasks/types';
import { formatDueDate } from '@/modules/tasks/utils/dueDate';
import { taskRoute } from '@/modules/tasks/utils/routes';
import { taskListQuery } from '@/modules/tasks/utils/taskQueries';
import type { NoteSummary } from '@/modules/notes/types';
import { noteListQuery } from '@/modules/notes/utils/noteQueries';
import { noteRoute } from '@/modules/notes/utils/routes';
import type { SearchItem } from '@/modules/search/types';

/**
 * What the search finds besides pages and actions: the user's groups, and
 * the tasks (archive included), notes, members, subjects and announcements of
 * the group its group actions target. All of it is
 * search-only, so nothing loads before the user starts `searching`. A failed
 * load leaves its kind out silently: pages and actions still fill the search.
 */
export function useContentSearchItems(searching: Readonly<Ref<boolean>>) {
  const i18n = useI18n();
  const t = i18n.t.bind(i18n);
  const te = i18n.te.bind(i18n);
  const router = useRouter();
  const { activeGroupId, contextGroupId, userGroups, findGroup, timeZoneOf } =
    useGroups();
  const { openGroup } = useOpenGroup();
  const { roleLabels } = useGroupMemberRoles();
  const announcementListModal = useAnnouncementListModal();

  const groupId = computed(() => contextGroupId.value ?? '');
  const groupPersonalized = computed(
    () => findGroup(contextGroupId.value)?.personalized ?? false,
  );
  const loadsGroup = computed(() => searching.value && !!contextGroupId.value);

  // The task list's unfiltered views, so the two share their cache entries.
  const taskList = (archived: boolean) =>
    useQuery(
      computed(() => ({
        ...taskListQuery(groupId.value, {
          archived,
          hideChecked: false,
          personalized: groupPersonalized.value,
        }),
        enabled: loadsGroup.value,
      })),
    );
  const tasks = taskList(false);
  const archivedTasks = taskList(true);
  // The library's view, so the two share their cache entry.
  const notes = useQuery(
    computed(() => ({
      ...noteListQuery(groupId.value, groupPersonalized.value),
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

  /** The announcements list shows those of the group on screen. */
  async function showAnnouncementsOf(targetGroupId: string) {
    if (activeGroupId.value !== targetGroupId) {
      await router.push({
        name: 'group-home',
        params: { groupId: targetGroupId },
      });
    }
    if (activeGroupId.value === targetGroupId) announcementListModal.show();
  }

  function taskItem(task: Task, parent: string, icon: Component): SearchItem {
    return {
      id: `task-${task.id}`,
      label: task.title,
      parent,
      description: [
        subjectLabel(task.subjectName, t, te),
        task.type
          ? t(`tasks.types.${task.type}`)
          : t(`tasks.categories.${task.category}`),
        formatDueDate(
          new Date(task.dueDate),
          i18n.locale.value,
          'short',
          timeZoneOf(groupId.value),
        ),
      ].join(', '),
      kind: 'link',
      icon,
      run: () => router.push(taskRoute(groupId.value, task.id)),
      searchOnly: true,
    };
  }

  const taskItems = computed<SearchItem[]>(() => {
    const current = tasks.data.value?.items ?? [];
    const currentIds = new Set(current.map((task) => task.id));
    // Archiving reloads the two lists one after the other, so a task can
    // briefly be in both.
    const archived = (archivedTasks.data.value?.items ?? []).filter(
      (task) => !currentIds.has(task.id),
    );
    return [
      ...current.map((task) => taskItem(task, t('tasks.list.title'), ListTodo)),
      ...archived.map((task) =>
        taskItem(task, t('tasks.filters.archive'), Archive),
      ),
    ];
  });

  // A note is found by its topic and the start of its text, too, which the
  // description carries. One of another course says whose it is.
  const noteItem = (note: NoteSummary): SearchItem => ({
    id: `note-${note.id}`,
    label: note.title,
    parent: t('notes.library.title'),
    description: [
      note.takesCourse
        ? subjectLabel(note.subjectName, t, te)
        : formatSubjectDisplay(note.subjectName, note.courseName, t, te),
      note.topic,
      note.excerpt.replace(/\s+/g, ' ').slice(0, 80),
    ]
      .filter(Boolean)
      .join(', '),
    kind: 'link',
    icon: NotebookText,
    run: () => router.push(noteRoute(groupId.value, note.id)),
    searchOnly: true,
  });

  const noteItems = computed<SearchItem[]>(() =>
    (notes.data.value?.notes ?? []).map(noteItem),
  );

  const memberItems = computed<SearchItem[]>(() =>
    (members.data.value ?? []).map((member) => ({
      id: `member-${member.userId}`,
      label: member.name,
      parent: t('groups.members.title'),
      description: roleLabels.value[member.role],
      kind: 'link',
      avatar: { name: member.name, picture: member.avatarUrl },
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

  const loading = computed(
    () =>
      loadsGroup.value &&
      [tasks, archivedTasks, notes, members, subjects, announcements].some(
        (query) => query.isLoading.value,
      ),
  );

  const items = computed(() => [
    ...taskItems.value,
    ...noteItems.value,
    ...memberItems.value,
    ...subjectItems.value,
    ...groupItems.value,
    ...announcementItems.value,
  ]);
  return { items, loading };
}
