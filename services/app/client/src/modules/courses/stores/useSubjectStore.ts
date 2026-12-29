import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { queryClient } from '@/api/queryClient';
import type { CourseDto, SubjectDto } from '@/api/schema';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { courseSelectionFor } from '@/modules/courses/types';
import { subjectsQuery } from '@/modules/courses/utils/courseQueries';
import { useGroupSubjects } from '@/modules/courses/composables/useGroupSubjects';

export type Course = CourseDto;
export type Subject = SubjectDto;

/**
 * Subjects of the group on screen. A form for another group reads that
 * group's subjects itself (`useGroupSubjects`).
 */
export const useSubjectStore = defineStore('subjectStore', () => {
  const { findGroup } = useGroups();

  const groupId = ref<string | null>(null);
  const { subjects, loading, loadFailed, daltonSubjects } =
    useGroupSubjects(groupId);

  /** Resolves once the group's subjects are known, or failed to load. */
  async function loadSubjects(target: string): Promise<void> {
    groupId.value = target;
    await queryClient.fetchQuery(subjectsQuery(target)).catch(() => undefined);
  }

  const withCourses = (selection: 'required' | 'optional') =>
    subjects.value.filter(
      (s) =>
        courseSelectionFor(s.category) === selection && s.courses.length >= 1,
    );

  /** Subjects whose course a member has to pick. */
  const requiredCourseSubjects = computed(() => withCourses('required'));

  /** Subjects where a member picks one course or none — all Abitur subjects. */
  const optionalCourseSubjects = computed(() => withCourses('optional'));

  /** Both, the required ones first. */
  const courseSubjects = computed(() => [
    ...requiredCourseSubjects.value,
    ...optionalCourseSubjects.value,
  ]);

  const groupType = computed(
    () => findGroup(groupId.value)?.groupType ?? 'regular',
  );

  return {
    groupId,
    subjects,
    loading,
    loadFailed,
    loadSubjects,
    daltonSubjects,
    groupType,
    requiredCourseSubjects,
    optionalCourseSubjects,
    courseSubjects,
  };
});
