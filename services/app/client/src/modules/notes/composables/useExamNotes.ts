import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { useGroups } from '@/modules/groups/composables/useGroups';
import {
  dayOfExamBefore,
  examDays,
  notesBetween,
} from '@/modules/notes/utils/examNotes';
import type { Task } from '@/modules/tasks/types';
import { schoolDayOf } from '@/modules/tasks/utils/dueDate';
import { taskListQuery } from '@/modules/tasks/utils/taskQueries';
import { useNoteLibrary } from './useNoteLibrary';

/**
 * What the group wrote down for an exam: its course's notes since the exam
 * before it. Where none is known, also because it could not be loaded, all
 * notes up to the exam.
 */
export function useExamNotes(
  groupId: MaybeRefOrGetter<string>,
  exam: MaybeRefOrGetter<Task>,
) {
  const library = useNoteLibrary(groupId);
  const { timeZoneOf } = useGroups();

  // Which list an exam is in is up to the member, who may have archived it or
  // never checked it off.
  const examsOfSubject = (archived: boolean) =>
    useQuery(
      computed(() =>
        taskListQuery(toValue(groupId), {
          category: 'exam',
          archived,
          subjectId: toValue(exam).subjectId ?? undefined,
          hideChecked: false,
          personalized: false,
        }),
      ),
    );
  const current = examsOfSubject(false);
  const archived = examsOfSubject(true);

  const timeZone = computed(() => timeZoneOf(toValue(groupId)));
  const shelf = computed(() => {
    const { subjectId, subjectName, courseId } = toValue(exam);
    return library.shelfFor({
      subjectId: subjectId ?? null,
      subjectName,
      courseId: courseId ?? null,
    });
  });

  /** The day of the exam before, or undefined where none is known. */
  const since = computed(() =>
    dayOfExamBefore(
      toValue(exam),
      [
        ...(current.data.value?.items ?? []),
        ...(archived.data.value?.items ?? []),
      ],
      timeZone.value,
    ),
  );
  const lastDay = computed(() => examDays(toValue(exam), timeZone.value).last);

  const notes = computed(() =>
    notesBetween(shelf.value?.notes ?? [], since.value, lastDay.value),
  );

  return {
    shelf,
    since,
    notes,
    isOver: computed(
      () => lastDay.value < schoolDayOf(new Date(), timeZone.value),
    ),
    /** Until it is known where the notes start. */
    isPending: computed(
      () =>
        library.loading.value ||
        current.isPending.value ||
        archived.isPending.value,
    ),
  };
}
