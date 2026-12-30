import { computed, reactive } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import type { CourseSelectionDto, CourseSetup } from '@/api/schema';
import { courseSelectionFor, type Subject } from '@/modules/courses/types';
import { useCourseTypeNames } from './useCourseTypeNames';
import { useGroupSubjects } from './useGroupSubjects';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { invalidatePersonalizedViews } from '@/modules/courses/utils/personalization';
import {
  courseSelections,
  NO_COURSE,
} from '@/modules/courses/utils/courseSelections';
import {
  courseLabel,
  subjectLabel,
} from '@/modules/courses/utils/subjectLabels';
import type { UnitOption } from '@/common/components/BaseSelect.vue';

export type Enrollment = CourseSelectionDto;

/**
 * The member's course per subject of `groupId`, shared by the course setup
 * and the "My courses" settings page.
 */
export function useCourseSelection(groupId: string) {
  const i18n = useI18n();
  const t = i18n.t.bind(i18n);
  const te = i18n.te.bind(i18n);
  const { subjects, courseSubjects, requiredCourseSubjects } =
    useGroupSubjects(groupId);
  const userStore = useUserStore();
  const queryClient = useQueryClient();
  const { setCourseSetup } = useGroups();
  const { typeHint } = useCourseTypeNames(groupId);

  const selections = reactive<Record<string, string>>({});
  const picked: Record<string, string> = {};

  function pickCourse(subjectId: string, courseId: string) {
    picked[subjectId] = courseId;
    selections[subjectId] = courseId;
  }

  function showSelections(enrolled: Enrollment[], kept = {}) {
    for (const key of Object.keys(selections)) {
      delete selections[key];
    }
    Object.assign(
      selections,
      courseSelections(courseSubjects.value, enrolled, kept),
    );
  }

  /** Shows the saved courses in place of everything chosen here. */
  const resetSelections = (enrolled: Enrollment[]) => showSelections(enrolled);

  /** Follows changed subjects without undoing what was picked with pickCourse. */
  const refreshSelections = (enrolled: Enrollment[]) =>
    showSelections(enrolled, picked);

  function translatedName(name: string): string {
    return subjectLabel(name, t, te);
  }

  function optionsForSubject(subject: Subject) {
    const options = subject.courses.map((course): UnitOption => ({
      label: courseLabel(course.name, t, te),
      value: course.id,
      hint: typeHint(course.courseType),
    }));
    if (courseSelectionFor(subject.category) === 'optional') {
      options.unshift({ label: t('courses.course.none'), value: NO_COURSE });
    }
    return options;
  }

  const hasRequiredSelections = computed(() =>
    requiredCourseSubjects.value.every((subject) => !!selections[subject.id]),
  );

  const selectedCourses = computed<Enrollment[]>(() =>
    courseSubjects.value.flatMap((subject) => {
      const courseId = selections[subject.id];
      return courseId &&
        courseId !== NO_COURSE &&
        subject.courses.some((c) => c.id === courseId)
        ? [{ subjectId: subject.id, courseId }]
        : [];
    }),
  );

  function replaceGroupCourses(courses: Enrollment[], setup: CourseSetup) {
    const groupSubjectIds = new Set(subjects.value.map((s) => s.id));
    const otherGroupsCourses = (userStore.user?.courses ?? []).filter(
      (c) => !groupSubjectIds.has(c.subjectId),
    );
    userStore.updateUser({ courses: [...otherGroupsCourses, ...courses] });
    setCourseSetup(groupId, setup);
    void invalidatePersonalizedViews(queryClient, groupId);
  }

  const save = useMutation({
    mutationFn: (courses: Enrollment[]) =>
      unwrap(
        api.PATCH('/groups/{group_id}/me/courses', {
          params: { path: { group_id: groupId } },
          body: { courses },
        }),
      ),
    onSuccess: (_, courses) => replaceGroupCourses(courses, 'done'),
  });

  const reset = useMutation({
    mutationFn: () =>
      unwrap(
        api.DELETE('/groups/{group_id}/me/courses', {
          params: { path: { group_id: groupId } },
        }),
      ),
    onSuccess: () => replaceGroupCourses([], 'pending'),
  });

  /** Saving, even nothing, completes the member's course setup. */
  async function saveCourses(courses: Enrollment[]): Promise<void> {
    await save.mutateAsync(courses);
  }

  /** Clears the member's courses and asks for them again. */
  async function resetCourses(): Promise<void> {
    await reset.mutateAsync();
  }

  return {
    selections,
    pickCourse,
    resetSelections,
    refreshSelections,
    translatedName,
    optionsForSubject,
    hasRequiredSelections,
    selectedCourses,
    saveCourses,
    resetCourses,
  };
}
