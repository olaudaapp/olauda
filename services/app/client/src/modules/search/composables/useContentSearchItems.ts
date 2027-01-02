import { computed, type Component, type Ref } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useQuery, useQueryClient } from '@tanstack/vue-query';
import {
  AnnouncementIcon,
  ArchiveIcon,
  CourseIcon,
  NoteIcon,
  SubjectIcon,
  TaskIcon,
} from '@/common/icons';
import { formatDate } from '@/common/utils/formatDate';
import { useAnnouncementListModal } from '@/modules/announcements/stores/useAnnouncementListModal';
import { groupAnnouncementsQuery } from '@/modules/announcements/utils/announcementQueries';
import { subjectsQuery } from '@/modules/courses/utils/courseQueries';
import { useCourseTypeNames } from '@/modules/courses/composables/useCourseTypeNames';
import {
  ownSubjectDisplay,
  subjectLabel,
} from '@/modules/courses/utils/subjectLabels';
import { ROLE_LABELS } from '@/modules/groups/utils/roles';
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
import {
  taskChecksQuery,
  taskListQuery,
} from '@/modules/tasks/utils/taskQueries';
import type { NoteSummary } from '@/modules/notes/types';
import { noteListQuery } from '@/modules/notes/utils/noteQueries';
import { noteRoute } from '@/modules/notes/utils/routes';
import type { SearchItem } from '@/modules/search/types';
import type { RecentSearch } from '@/modules/search/utils/recentSearches';
import { upcomingTasks } from '@/modules/search/utils/upcomingTasks';

type ContentKind = 'task' | 'note' | 'member' | 'subject' | 'announcement';

/** What has to load for an item to show, by the first part of its id. */
const KIND_BY_PREFIX: Record<string, ContentKind | undefined> = {
  task: 'task',
  note: 'note',
  member: 'member',
  subject: 'subject',
  course: 'subject',
  announcement: 'announcement',
};

/**
 * What the search finds besides pages and actions: the user's groups, and
 * the tasks (archive included), notes, members, subjects and announcements of
 * the group its group actions target. All of it is search-only and loads once
 * the user starts `searching`. While `browsing` the recent searches, only what
 * those need loads, and the tasks, which stand in where there are none. A
 * failed load leaves its kind out silently.
 */
export function useContentSearchItems(
  searching: Readonly<Ref<boolean>>,
  browsing: Readonly<Ref<boolean>>,
  recentSearches: Readonly<Ref<RecentSearch[]>>,
) {
  const i18n = useI18n();
  const t = i18n.t.bind(i18n);
  const te = i18n.te.bind(i18n);
  const router = useRouter();
  const { activeGroupId, contextGroupId, userGroups, findGroup, timeZoneOf } =
    useGroups();
  const { openGroup } = useOpenGroup();
  const announcementListModal = useAnnouncementListModal();
  const queryClient = useQueryClient();

  const groupId = computed(() => contextGroupId.value ?? '');
  const { optionLabel } = useCourseTypeNames(groupId);
  const groupPersonalized = computed(
    () => findGroup(contextGroupId.value)?.personalized ?? false,
  );
  const recentKinds = computed(
    () =>
      new Set(
        recentSearches.value
          .filter((search) => search.groupId)
          .map(({ id }) => KIND_BY_PREFIX[id.slice(0, id.indexOf('-'))]),
      ),
  );
  const needs = (kind: ContentKind) =>
    !!contextGroupId.value &&
    (searching.value || (browsing.value && recentKinds.value.has(kind)));
  const needsTasks = computed(
    () => !!contextGroupId.value && (searching.value || browsing.value),
  );
  const needsChecks = computed(() => needsTasks.value && browsing.value);

  // The task list's unfiltered views, so the two share their cache entries.
  const taskList = (archived: boolean) =>
    useQuery(
      computed(() => ({
        ...taskListQuery(groupId.value, {
          archived,
          hideChecked: false,
          personalized: groupPersonalized.value,
        }),
        enabled: archived ? needs('task') : needsTasks.value,
      })),
    );
  const tasks = taskList(false);
  const archivedTasks = taskList(true);
  const checks = useQuery({ ...taskChecksQuery(), enabled: needsChecks });
  // With their whole texts, which the library's list leaves out. That one
  // stands in until they are there.
  const notes = useQuery(
    computed(() => ({
      ...noteListQuery(groupId.value, groupPersonalized.value, {
        fullText: true,
      }),
      placeholderData: () =>
        queryClient.getQueryData(
          noteListQuery(groupId.value, groupPersonalized.value).queryKey,
        ),
      enabled: needs('note'),
    })),
  );
  const members = useQuery(
    computed(() => ({
      ...groupMembersQuery(groupId.value),
      enabled: needs('member'),
    })),
  );
  const subjects = useQuery(
    computed(() => ({
      ...subjectsQuery(groupId.value),
      enabled: needs('subject'),
    })),
  );
  const announcements = useQuery(
    computed(() => ({
      ...groupAnnouncementsQuery(groupId.value),
      enabled: needs('announcement'),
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

  function taskItem(task: Task, icon: Component, parent?: string): SearchItem {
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
      groupId: groupId.value,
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
      ...current.map((task) => taskItem(task, TaskIcon, t('tasks.list.title'))),
      ...archived.map((task) =>
        taskItem(task, ArchiveIcon, t('tasks.filters.archive')),
      ),
    ];
  });

  const upcoming = computed<SearchItem[]>(() =>
    upcomingTasks(tasks.data.value?.items ?? [], {
      checkedIds: new Set(checks.data.value?.itemIds),
      now: new Date(),
      timeZone: timeZoneOf(groupId.value),
    }).map((task) => taskItem(task, TaskIcon)),
  );

  const noteItem = (note: NoteSummary): SearchItem => ({
    id: `note-${note.id}`,
    label: note.title,
    parent: t('notes.library.title'),
    description: ownSubjectDisplay(note, t, te),
    text: note.excerpt,
    kind: 'link',
    icon: NoteIcon,
    run: () => router.push(noteRoute(groupId.value, note.id)),
    searchOnly: true,
    groupId: groupId.value,
  });

  const noteItems = computed<SearchItem[]>(() =>
    (notes.data.value?.notes ?? []).map(noteItem),
  );

  const memberItems = computed<SearchItem[]>(() =>
    (members.data.value ?? []).map((member) => ({
      id: `member-${member.userId}`,
      label: member.name,
      parent: t('groups.members.title'),
      description: t(ROLE_LABELS[member.role]),
      kind: 'link',
      avatar: {
        name: member.name,
        picture: member.avatarUrl,
        personId: member.userId,
      },
      run: () => router.push(groupMemberRoute(groupId.value, member.userId)),
      searchOnly: true,
      groupId: groupId.value,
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
          icon: SubjectIcon,
          run: open,
          searchOnly: true,
          groupId: groupId.value,
        },
        ...subject.courses.map((course): SearchItem => ({
          id: `course-${course.id}`,
          label: optionLabel(course),
          parent: name,
          kind: 'link',
          icon: CourseIcon,
          run: open,
          searchOnly: true,
          groupId: groupId.value,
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
      unsaved: true,
    })),
  );

  const announcementItems = computed<SearchItem[]>(() =>
    (announcements.data.value ?? []).map((announcement) => ({
      id: `announcement-${announcement.id}`,
      label: announcement.content,
      parent: t('announcements.title'),
      description: formatDate(announcement.createdAt),
      kind: 'link',
      icon: AnnouncementIcon,
      run: () => showAnnouncementsOf(groupId.value),
      searchOnly: true,
      groupId: groupId.value,
    })),
  );

  const loading = computed(
    () =>
      (needsTasks.value && tasks.isLoading.value) ||
      (needsChecks.value && checks.isLoading.value) ||
      (needs('task') && archivedTasks.isLoading.value) ||
      (needs('note') && notes.isLoading.value) ||
      (needs('member') && members.isLoading.value) ||
      (needs('subject') && subjects.isLoading.value) ||
      (needs('announcement') && announcements.isLoading.value),
  );

  const items = computed(() => [
    ...taskItems.value,
    ...noteItems.value,
    ...memberItems.value,
    ...subjectItems.value,
    ...groupItems.value,
    ...announcementItems.value,
  ]);
  return { items, upcoming, loading };
}
