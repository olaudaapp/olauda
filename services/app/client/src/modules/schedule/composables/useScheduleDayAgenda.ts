import { computed, type Ref } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { taskListQuery } from '@/modules/tasks/utils/taskQueries';
import { tasksOnDay, notesOnDay } from '@/modules/schedule/utils/dayItems';
import { useOpenTaskCounts } from '@/modules/tasks/composables/useOpenTaskCounts';
import { useNoteLibrary } from '@/modules/notes/composables/useNoteLibrary';

/** The picker counts open tasks. The day beside it also includes completed and archived work. */
export function useScheduleDayAgenda(
  groupId: string,
  isPersonalized: Readonly<Ref<boolean>>,
  selectedDate: Readonly<Ref<string>>,
  enabled: Readonly<Ref<boolean>>,
) {
  const { openTasksOn, groupHasTasks, tasks } = useOpenTaskCounts(
    groupId,
    isPersonalized,
  );

  const library = useNoteLibrary(groupId);
  /** The library also holds the other courses of the member's levels. */
  const notes = computed(() =>
    isPersonalized.value
      ? library.notes.value.filter(({ takesCourse }) => takesCourse)
      : library.notes.value,
  );
  const { timeZoneOf } = useGroups();
  const archive = useQuery(
    computed(() => ({
      ...taskListQuery(groupId, {
        archived: true,
        hideChecked: false,
        personalized: isPersonalized.value,
      }),
      enabled: enabled.value,
    })),
  );
  const dayTasks = computed(() =>
    tasksOnDay(
      selectedDate.value,
      timeZoneOf(groupId),
      tasks.data.value?.items ?? [],
      archive.data.value?.items ?? [],
    ),
  );
  const dayNotes = computed(() => notesOnDay(selectedDate.value, notes.value));
  const agendaLoading = computed(
    () =>
      tasks.isPending.value || archive.isPending.value || library.loading.value,
  );
  const taskError = computed(
    () => tasks.isLoadingError.value || archive.isLoadingError.value,
  );
  function retryTasks() {
    if (tasks.isLoadingError.value) void tasks.refetch();
    if (archive.isLoadingError.value) void archive.refetch();
  }

  const agendaEmpty = computed(
    () =>
      !agendaLoading.value &&
      !taskError.value &&
      !library.loadError.value &&
      !dayTasks.value.length &&
      !dayNotes.value.length,
  );
  return {
    openTasksOn,
    groupHasTasks,
    notes,
    dayTasks,
    dayNotes,
    agendaLoading,
    agendaEmpty,
    taskError,
    noteError: library.loadError,
    retryTasks,
    retryNotes: library.reload,
  };
}
