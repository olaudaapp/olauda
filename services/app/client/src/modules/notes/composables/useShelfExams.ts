import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { examsOfCourse, notesByExam } from '@/modules/notes/utils/examNotes';
import type { ShelfView } from '@/modules/notes/utils/shelves';
import { schoolDayOf } from '@/modules/tasks/utils/dueDate';
import { useSubjectExams } from './useSubjectExams';

/** What a shelf has for the next and the last exam, of the course it is open on. */
export function useShelfExams(
  groupId: MaybeRefOrGetter<string>,
  view: MaybeRefOrGetter<ShelfView | undefined>,
) {
  const { timeZoneOf } = useGroups();

  /** None while the notes of several courses show, each with exams of its own. */
  const course = computed(() => {
    const shown = toValue(view);
    if (!shown || (shown.shelf.courses.length > 0 && !shown.course)) {
      return undefined;
    }
    const { subjectId, subjectName } = shown.shelf;
    return { subjectId, subjectName, courseId: shown.course?.id ?? null };
  });
  const { exams, isPending } = useSubjectExams(groupId, course);

  return {
    byExam: computed(() => {
      if (!course.value || isPending.value) return {};
      const timeZone = timeZoneOf(toValue(groupId));
      return notesByExam(
        toValue(view)?.notes ?? [],
        examsOfCourse(exams.value, course.value),
        timeZone,
        schoolDayOf(new Date(), timeZone),
      );
    }),
    isPending: computed(() => !!course.value && isPending.value),
  };
}
