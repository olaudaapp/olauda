import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useGroups } from '@/modules/groups/composables/useGroups';
import {
  dayOfExamBefore,
  examDays,
  examsOfCourse,
  notesBetween,
} from '@/modules/notes/utils/examNotes';
import type { Task } from '@/modules/tasks/types';
import { schoolDayOf } from '@/modules/tasks/utils/dueDate';
import { useNoteLibrary } from './useNoteLibrary';
import { useSubjectExams } from './useSubjectExams';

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
  const { exams, isPending } = useSubjectExams(groupId, exam);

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
      examsOfCourse(exams.value, toValue(exam)),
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
    isPending: computed(() => library.loading.value || isPending.value),
  };
}
