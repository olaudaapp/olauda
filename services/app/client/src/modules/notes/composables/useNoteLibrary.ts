import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroupSubjects } from '@/modules/courses/composables/useGroupSubjects';
import { useGroups } from '@/modules/groups/composables/useGroups';
import type { NoteSummary } from '@/modules/notes/types';
import { noteListQuery } from '@/modules/notes/utils/noteQueries';
import {
  buildShelves,
  shelfKeyOf,
  shelfPrefill,
  type NoteShelf,
  type ShelfAddress,
  type ShelfContext,
} from '@/modules/notes/utils/shelves';
import { useShelfLabels } from './useShelfLabels';

/**
 * The group's notes on their shelves. Every page of the notes, the lesson
 * page and a task's page read the same list, which the server keeps current
 * through the group's `notes` topic.
 */
export function useNoteLibrary(groupId: MaybeRefOrGetter<string>) {
  const userStore = useUserStore();
  const { findGroup } = useGroups();
  const { sortShelves } = useShelfLabels();

  const personalized = computed(
    () => findGroup(toValue(groupId))?.personalized ?? false,
  );

  const query = useQuery(
    computed(() => ({
      ...noteListQuery(toValue(groupId), personalized.value),
      // Switching the displayed courses keeps the shelves on screen until
      // the other list arrives.
      placeholderData: keepPreviousData,
    })),
  );
  const subjectSource = useGroupSubjects(groupId);

  const context = computed<ShelfContext>(() => ({
    groupType: findGroup(toValue(groupId))?.groupType ?? 'regular',
    subjects: subjectSource.subjects.value,
    enrolledCourseIds: new Set(
      (userStore.user?.courses ?? []).map(({ courseId }) => courseId),
    ),
  }));

  const notes = computed<NoteSummary[]>(() => query.data.value?.notes ?? []);
  const shelves = computed(() =>
    sortShelves(buildShelves(notes.value, context.value)),
  );

  /** Shelves are keyed by subject and course, so they wait for both. */
  const loading = computed(
    () => query.isPending.value || subjectSource.loading.value,
  );
  /** Nothing to show, as loading the notes failed. */
  const loadError = computed(() => query.isLoadingError.value);

  const shelfKeyFor = (address: ShelfAddress) =>
    shelfKeyOf(address, context.value);

  const findShelf = (key: string) =>
    shelves.value.find((shelf) => shelf.key === key);

  /**
   * The shelf of a subject and course, such as a task's or a lesson's. For
   * the whole subject, that of the member's own course of it.
   */
  function shelfFor(subject: {
    subjectId: string | null;
    subjectName: string;
    courseId: string | null;
  }) {
    const offered = subjectSource.subjects.value.find(
      ({ id }) => id === subject.subjectId,
    );
    const course = subject.courseId
      ? offered?.courses.find(({ id }) => id === subject.courseId)
      : offered?.courses.find(({ id }) =>
          context.value.enrolledCourseIds.has(id),
        );
    return findShelf(
      shelfKeyOf(
        {
          subjectId: subject.subjectId,
          subjectName: subject.subjectName,
          courseId: course?.id ?? subject.courseId,
          courseName: course?.name ?? null,
          courseType: course?.courseType ?? null,
        },
        context.value,
      ),
    );
  }

  /** What a new note for the shelf starts out with. */
  const prefillFor = (shelf: NoteShelf) => shelfPrefill(shelf, context.value);

  async function reload(): Promise<void> {
    await query.refetch();
  }

  return {
    notes,
    shelves,
    personalized,
    hiddenByCourses: computed(() => query.data.value?.hiddenByCourses ?? 0),
    loading,
    loadError,
    reload,
    shelfKeyFor,
    findShelf,
    shelfFor,
    prefillFor,
  };
}
