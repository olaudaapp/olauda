import { computed, watch, type Component, type Ref } from 'vue';
import { storeToRefs } from 'pinia';
import { StorageSerializers, useLocalStorage } from '@vueuse/core';
import { useQuery } from '@tanstack/vue-query';
import { useRoute, type RouteLocationRaw } from 'vue-router';
import { CheckCircle2, Circle, NotebookText } from '@lucide/vue';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { noteListQuery } from '@/modules/notes/utils/noteQueries';
import { noteRoute } from '@/modules/notes/utils/routes';
import type { Task } from '@/modules/tasks/types';
import { taskRoute } from '@/modules/tasks/utils/routes';
import {
  taskChecksQuery,
  taskListQuery,
  taskPinsQuery,
} from '@/modules/tasks/utils/taskQueries';
import {
  pageOfRoute,
  rememberPage,
  type RecentPagesRecord,
} from '@/shell/utils/recentPages';

/** A task or note the sidebar leads to. */
export interface SidebarPage {
  key: string;
  label: string;
  icon: Component;
  to: RouteLocationRaw;
}

const SHOWN_RECENT_PAGES = 8;

/**
 * What the sidebar lists of the group besides its pages: how many tasks are
 * open, those the member pinned, and the tasks and notes last opened on this
 * device. Only their ids are remembered; the titles come from the lists the
 * group's pages load, so what was deleted or archived drops out.
 *
 * Nothing is loaded before `enabled`.
 */
export function useSidebarPages(
  groupId: Readonly<Ref<string | null>>,
  enabled: Readonly<Ref<boolean>>,
) {
  const route = useRoute();
  const { user } = storeToRefs(useUserStore());
  const { findGroup } = useGroups();

  const record = useLocalStorage<RecentPagesRecord | null>(
    'olauda:recent-pages',
    null,
    { serializer: StorageSerializers.object },
  );
  watch(
    [() => pageOfRoute(route, Date.now()), () => user.value?.id],
    ([page, userId]) => {
      if (page && userId) {
        record.value = rememberPage(record.value, userId, page);
      }
    },
    { immediate: true },
  );

  const recentPages = computed(() =>
    record.value?.userId === user.value?.id
      ? (record.value?.pages ?? []).filter(
          (page) => page.groupId === groupId.value,
        )
      : [],
  );

  const personalized = computed(
    () => findGroup(groupId.value)?.personalized ?? false,
  );
  const canLoad = computed(() => enabled.value && groupId.value !== null);
  const tasksQuery = useQuery(
    computed(() => ({
      ...taskListQuery(groupId.value ?? '', {
        archived: false,
        hideChecked: false,
        personalized: personalized.value,
      }),
      enabled: canLoad.value,
    })),
  );
  const notesQuery = useQuery(
    computed(() => ({
      ...noteListQuery(groupId.value ?? '', personalized.value),
      enabled:
        canLoad.value && recentPages.value.some(({ kind }) => kind === 'note'),
    })),
  );
  const checksQuery = useQuery({ ...taskChecksQuery(), enabled: canLoad });
  const pinsQuery = useQuery({ ...taskPinsQuery(), enabled: canLoad });

  const tasks = computed(() => tasksQuery.data.value?.items ?? []);
  const checkedIds = computed(() => new Set(checksQuery.data.value?.itemIds));
  const pinnedIds = computed(() => new Set(pinsQuery.data.value?.itemIds));

  /** Undefined until the tasks and the member's checks have loaded. */
  const openTaskCount = computed(() =>
    tasksQuery.data.value && checksQuery.data.value
      ? tasks.value.filter(({ id }) => !checkedIds.value.has(id)).length
      : undefined,
  );

  const pageOfTask = (group: string, { id, title }: Task): SidebarPage => ({
    key: `task:${id}`,
    label: title,
    icon: checkedIds.value.has(id) ? CheckCircle2 : Circle,
    to: taskRoute(group, id),
  });

  const pinned = computed<SidebarPage[]>(() => {
    const group = groupId.value;
    if (!group) return [];
    return tasks.value
      .filter(({ id }) => pinnedIds.value.has(id))
      .map((task) => pageOfTask(group, task));
  });

  const recent = computed<SidebarPage[]>(() => {
    const tasksById = new Map(tasks.value.map((task) => [task.id, task]));
    const notesById = new Map(
      notesQuery.data.value?.notes.map((note) => [note.id, note]),
    );
    return recentPages.value
      .flatMap(({ groupId: group, kind, id }): SidebarPage[] => {
        if (kind === 'note') {
          const note = notesById.get(id);
          return note
            ? [
                {
                  key: `note:${id}`,
                  label: note.title,
                  icon: NotebookText,
                  to: noteRoute(group, id),
                },
              ]
            : [];
        }
        const task = tasksById.get(id);
        return task && !pinnedIds.value.has(id)
          ? [pageOfTask(group, task)]
          : [];
      })
      .slice(0, SHOWN_RECENT_PAGES);
  });

  /** Whether everything listed has arrived, so it can show at once. */
  const loaded = computed(
    () =>
      !tasksQuery.isPending.value &&
      !checksQuery.isPending.value &&
      !pinsQuery.isPending.value &&
      !notesQuery.isLoading.value,
  );

  return { openTaskCount, pinned, recent, loaded };
}
