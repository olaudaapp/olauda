import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';
import {
  taskChecksQuery,
  taskListQuery,
} from '@/modules/tasks/utils/taskQueries';
import { useNoteLibrary } from '@/modules/notes/composables/useNoteLibrary';
import { examToStudyFor } from '@/modules/notes/utils/examToStudyFor';

/**
 * The member's next open exam and the shelf with the notes to study for it.
 * Only once the member picked their courses, or the group has none to pick,
 * is it certain which exams are theirs. The list already leaves out checked
 * tasks; the checks also catch one checked off since it loaded.
 */
export function useExamToStudyFor(groupId: MaybeRefOrGetter<string>) {
  const userStore = useUserStore();
  const library = useNoteLibrary(groupId);
  const { findGroup } = useGroups();

  const coursesKnown = computed(() => {
    const setup = findGroup(toValue(groupId))?.courseSetup;
    return setup === 'done' || setup === 'not_needed';
  });

  const exams = useQuery(
    computed(() => ({
      ...taskListQuery(toValue(groupId), {
        category: 'exam',
        archived: false,
        hideChecked: true,
        personalized: userStore.user?.personalized ?? false,
      }),
      enabled: coursesKnown.value,
    })),
  );
  const checks = useQuery(taskChecksQuery());
  const checkedIds = computed(() => new Set(checks.data.value?.itemIds));

  const exam = computed(() =>
    !coursesKnown.value
      ? undefined
      : examToStudyFor(exams.data.value?.items ?? [], (id) =>
          checkedIds.value.has(id),
        ),
  );

  const shelf = computed(() => {
    if (!exam.value) return undefined;
    const { subjectId, subjectName, courseId } = exam.value;
    return library.shelfFor({
      subjectId: subjectId ?? null,
      subjectName,
      courseId: courseId ?? null,
    });
  });

  return { exam, shelf };
}
