import { onScopeDispose, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import type { ItemDto, ItemListDto, NoteListDto } from '@/api/schema';
import { queryClient } from '@/api/queryClient';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useSession } from '@/modules/auth/composables/useSession';
import {
  formatSubjectDisplay,
  subjectLabel,
} from '@/modules/courses/utils/subjectLabels';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { noteKeys } from '@/modules/notes/utils/noteQueries';
import { formatDueDate } from '@/modules/tasks/utils/dueDate';
import {
  taskKeys,
  type TaskListParams,
} from '@/modules/tasks/utils/taskQueries';
import type { SpotlightKind } from '@/shell/utils/nativeSpotlight';
import {
  groupsToForget,
  parseSpotlightRecord,
  spotlightDescription,
  type SpotlightItem,
  type SpotlightRecord,
} from '@/shell/utils/spotlightItems';

const RECORD_KEY = 'spotlight-index';
/** Optimistic writes and the refetch after them come in quick succession. */
const WRITE_DELAY_MS = 1000;

function readRecord(): SpotlightRecord | null {
  try {
    return parseSpotlightRecord(localStorage.getItem(RECORD_KEY));
  } catch {
    return null;
  }
}

function writeRecord(record: SpotlightRecord | null): void {
  try {
    if (record) localStorage.setItem(RECORD_KEY, JSON.stringify(record));
    else localStorage.removeItem(RECORD_KEY);
  } catch {
    // Without storage, a group the user leaves stays findable until sign-out.
  }
}

function startsWith(key: readonly unknown[], prefix: readonly unknown[]) {
  return prefix.every((part, index) => key[index] === part);
}

/** The task list's unfiltered view, which every open task of a group is in. */
function isWholeTaskList(params: unknown): boolean {
  if (typeof params !== 'object' || params === null) return false;
  const { archived, hideChecked, category, type, subjectId } =
    params as Partial<TaskListParams>;
  return !archived && !hideChecked && !category && !type && !subjectId;
}

/**
 * Lets Spotlight on iOS find the user's open tasks and notes, from the lists
 * the app loads anyway: whenever one arrives, its group's entries are
 * replaced. Leaving a group, signing out or another account removes them.
 */
export function useSpotlightIndex(): void {
  const router = useRouter();
  const i18n = useI18n();
  const t = i18n.t.bind(i18n);
  const te = i18n.te.bind(i18n);
  const account = useUserStore();
  const { isAuthReady, isLoggedIn } = useSession();
  const { userGroups, timeZoneOf } = useGroups();
  // The module, not the plugin in it: a promise resolved with the plugin would
  // take it for a promise, as Capacitor answers any property with a method.
  const native = import('@/shell/utils/nativeSpotlight');
  const pending = new Map<string, ReturnType<typeof setTimeout>>();

  function taskItem(groupId: string, task: ItemDto): SpotlightItem {
    return {
      path: router.resolve({
        name: 'group-task',
        params: { groupId, taskId: task.id },
      }).fullPath,
      title: task.title,
      description: spotlightDescription([
        subjectLabel(task.subjectName, t, te),
        formatDueDate(
          new Date(task.dueDate),
          i18n.locale.value,
          'short',
          timeZoneOf(groupId),
        ),
      ]),
    };
  }

  function noteItem(
    groupId: string,
    note: NoteListDto['notes'][number],
  ): SpotlightItem {
    return {
      path: router.resolve({
        name: 'group-note',
        params: { groupId, noteId: note.id },
      }).fullPath,
      title: note.title,
      description: spotlightDescription([
        note.takesCourse
          ? subjectLabel(note.subjectName, t, te)
          : formatSubjectDisplay(note.subjectName, note.courseName, t, te),
        note.topic,
      ]),
    };
  }

  function remember(groupId: string): void {
    const userId = account.user?.id;
    if (!userId) return;
    const record = readRecord();
    const groups = record?.userId === userId ? record.groups : [];
    if (!groups.includes(groupId)) {
      writeRecord({ userId, groups: [...groups, groupId] });
    }
  }

  function schedule(
    groupId: string,
    kind: SpotlightKind,
    items: () => SpotlightItem[],
  ): void {
    const id = `${groupId}.${kind}`;
    clearTimeout(pending.get(id));
    pending.set(
      id,
      setTimeout(() => {
        pending.delete(id);
        if (!isLoggedIn.value) return;
        remember(groupId);
        void native.then(({ spotlight }) =>
          spotlight.replace({ group: groupId, kind, items: items() }),
        );
      }, WRITE_DELAY_MS),
    );
  }

  const stopListening = queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action.type !== 'success') return;
    const key = event.query.queryKey;
    const groupId = key[1];
    if (typeof groupId !== 'string' || !isLoggedIn.value) return;

    if (startsWith(key, taskKeys.lists(groupId)) && isWholeTaskList(key[4])) {
      const list = event.action.data as ItemListDto;
      schedule(groupId, 'tasks', () =>
        list.items.map((task) => taskItem(groupId, task)),
      );
    } else if (startsWith(key, noteKeys.lists(groupId))) {
      const list = event.action.data as NoteListDto;
      schedule(groupId, 'notes', () =>
        list.notes.map((note) => noteItem(groupId, note)),
      );
    }
  });

  watch(
    () => (isAuthReady.value ? (account.user?.id ?? null) : undefined),
    (userId) => {
      if (userId === undefined) return;
      const record = readRecord();
      if (!record || record.userId === userId) return;
      writeRecord(null);
      void native.then(({ spotlight }) => spotlight.clear());
    },
    { immediate: true },
  );

  watch(
    () =>
      isAuthReady.value && isLoggedIn.value
        ? userGroups.value.map((group) => group.id)
        : null,
    (current) => {
      const record = readRecord();
      if (!current || !record || record.userId !== account.user?.id) return;
      const gone = groupsToForget(record.groups, current);
      if (gone.length === 0) return;
      writeRecord({
        userId: record.userId,
        groups: record.groups.filter((group) => !gone.includes(group)),
      });
      void native.then(({ spotlight }) =>
        spotlight.removeGroups({ groups: gone }),
      );
    },
    { immediate: true },
  );

  onScopeDispose(() => {
    stopListening();
    pending.forEach(clearTimeout);
  });
}
