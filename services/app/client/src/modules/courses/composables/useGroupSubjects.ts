import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { queryClient } from '@/api/queryClient';
import {
  courseSelectionFor,
  type CourseSelection,
  type Subject,
} from '@/modules/courses/types';
import { subjectsQuery } from '@/modules/courses/utils/courseQueries';

/**
 * The subjects of one group, read from its own query, so a form for another
 * group leaves the subjects of the page behind it alone.
 */
export function useGroupSubjects(groupId: MaybeRefOrGetter<string | null>) {
  const query = useQuery(
    computed(() => {
      const id = toValue(groupId);
      return { ...subjectsQuery(id ?? ''), enabled: id !== null };
    }),
    queryClient,
  );

  const subjects = computed<Subject[]>(() => query.data.value ?? []);
  const loading = computed(() => query.isLoading.value);
  const loaded = computed(() => query.isSuccess.value);
  const loadFailed = computed(() => query.isLoadingError.value);
  const retry = () => void query.refetch();

  /** Dalton tasks offer only Dalton subjects, unless the group marked none. */
  const daltonSubjects = computed(() => {
    const marked = subjects.value.filter((s) => s.isDalton);
    return marked.length > 0 ? marked : subjects.value;
  });

  const withCourses = (selection: CourseSelection) =>
    subjects.value.filter(
      (s) =>
        courseSelectionFor(s.category) === selection && s.courses.length > 0,
    );

  /** Subjects whose course a member has to pick. */
  const requiredCourseSubjects = computed(() => withCourses('required'));

  /** Subjects where a member picks one course or none. */
  const optionalCourseSubjects = computed(() => withCourses('optional'));

  /** Both, the required ones first. */
  const courseSubjects = computed(() => [
    ...requiredCourseSubjects.value,
    ...optionalCourseSubjects.value,
  ]);

  return {
    subjects,
    loading,
    loaded,
    loadFailed,
    retry,
    daltonSubjects,
    requiredCourseSubjects,
    optionalCourseSubjects,
    courseSubjects,
  };
}
