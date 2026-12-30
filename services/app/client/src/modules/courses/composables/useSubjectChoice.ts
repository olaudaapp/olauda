import {
  computed,
  ref,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue';
import { useI18n } from 'vue-i18n';
import type { ItemSubjectDto } from '@/api/schema';
import {
  CUSTOM_SUBJECT_MAX_LENGTH,
  subjectNeedsCourseChoice,
} from '@/modules/courses/types';
import {
  builtInSubjectKey,
  courseLabel,
  subjectLabel,
} from '@/modules/courses/utils/subjectLabels';
import { useCourseTypeNames } from './useCourseTypeNames';
import { useEnrolledCourses } from './useEnrolledCourses';
import { useGroupSubjects } from './useGroupSubjects';

/** The select's value for a subject the group doesn't have, typed in by hand. */
export const OTHER_SUBJECT = '__OTHER__';

type SubjectField = 'subject' | 'course' | 'name';

interface SubjectChoiceOptions {
  groupId: Readonly<Ref<string>>;
  /** What is edited; missing for something new. */
  initial?: {
    subjectId?: string | null;
    subjectName: string;
    courseId?: string | null;
  } | null;
  /** Only for something new. */
  prefill?: { subjectId?: string; customSubject?: string; courseId?: string };
  /** Offers only the subjects a Dalton task can be for. */
  onlyDalton?: MaybeRefOrGetter<boolean>;
}

/**
 * The subject a form asks for: one of the group's, with its course, or a name
 * typed in by hand. Picking a subject fills in the course the member attends.
 */
export function useSubjectChoice({
  groupId,
  initial,
  prefill = {},
  onlyDalton = false,
}: SubjectChoiceOptions) {
  const i18n = useI18n();
  const { t } = i18n;
  const te = i18n.te.bind(i18n);
  const { subjects, daltonSubjects } = useGroupSubjects(groupId);
  const { enrolledCourseForSubjectId, userSubjectsFirst } =
    useEnrolledCourses(subjects);
  const { typeHint } = useCourseTypeNames(groupId);

  const start = initial ?? {
    subjectId: prefill.subjectId,
    subjectName: prefill.customSubject ?? '',
    courseId: prefill.courseId,
  };

  /** A subject's id, or {@link OTHER_SUBJECT}; '' while none is picked. */
  const subjectSel = ref(
    start.subjectId ?? (start.subjectName ? OTHER_SUBJECT : ''),
  );
  const subjectOther = ref(start.subjectId ? '' : start.subjectName);
  const courseSel = ref(start.courseId ?? '');

  /** What the form opened with, before the member's own course is filled in. */
  const opened = {
    subject: subjectSel.value,
    course: courseSel.value,
    name: subjectOther.value,
  };

  const ownCourseId = computed(
    () => enrolledCourseForSubjectId(subjectSel.value)?.id ?? '',
  );

  /** Leaves a course that is chosen already alone. */
  function fillInOwnCourse() {
    if (!courseSel.value) courseSel.value = ownCourseId.value;
  }

  watch(
    subjectSel,
    () => {
      courseSel.value = ownCourseId.value;
    },
    { flush: 'sync' },
  );

  // A prefilled subject starts out with the member's course, like a picked one.
  if (prefill.subjectId) fillInOwnCourse();

  // Subjects can still be loading while the form is open, so the preselection
  // is retried once they arrive.
  watch(subjects, fillInOwnCourse);

  // Subjects belong to one group, so choosing another one swaps the whole list.
  watch(groupId, () => {
    if (subjectSel.value !== OTHER_SUBJECT) subjectSel.value = '';
    courseSel.value = '';
  });

  /** Whether a Dalton task can be for the subject chosen so far. */
  const fitsDalton = computed(
    () =>
      !subjectSel.value ||
      subjectSel.value === OTHER_SUBJECT ||
      daltonSubjects.value.some(({ id }) => id === subjectSel.value),
  );

  watch(
    () => toValue(onlyDalton),
    (isOnlyDalton) => {
      if (isOnlyDalton && subjects.value.length > 0 && !fitsDalton.value) {
        subjectSel.value = '';
      }
    },
  );

  const selectedSubject = computed(() =>
    subjects.value.find(({ id }) => id === subjectSel.value),
  );
  const needsCourse = computed(() => {
    const subject = selectedSubject.value;
    return (
      !!subject &&
      subjectNeedsCourseChoice(subject.category, subject.courses.length)
    );
  });

  const subjectOptions = computed(() => [
    ...userSubjectsFirst(
      toValue(onlyDalton) ? daltonSubjects.value : subjects.value,
    ).map(({ id, name }) => ({ label: subjectLabel(name, t, te), value: id })),
    { label: t('common.select.other'), value: OTHER_SUBJECT },
  ]);

  const courseOptions = computed(() =>
    (selectedSubject.value?.courses ?? []).map((course) => ({
      label: courseLabel(course.name, t, te),
      value: course.id,
      hint: typeHint(course.courseType),
    })),
  );

  /** What keeps the subject from being sent, shown until it is edited. */
  const problem = shallowRef<{ field: SubjectField; message: string } | null>(
    null,
  );
  watch([subjectSel, courseSel, subjectOther], () => {
    problem.value = null;
  });

  const errorOf = (field: SubjectField) =>
    problem.value?.field === field ? problem.value.message : '';

  /**
   * A typed name the group offers after all, in any language or spelling,
   * becomes that subject instead of a detached label.
   */
  function groupSubjectNamed(typed: string) {
    const lower = typed.toLowerCase();
    const builtInKey = builtInSubjectKey(typed);
    return subjects.value.find(
      ({ name }) =>
        name.toLowerCase() === lower ||
        name === builtInKey ||
        subjectLabel(name, t, te).toLowerCase() === lower,
    );
  }

  /**
   * The subject as the API takes it, or null with its field's error set.
   * `missingMessage` is that of a form sent without one.
   */
  function validSubject(missingMessage: string): ItemSubjectDto | null {
    const fail = (field: SubjectField, message: string) => {
      problem.value = { field, message };
      return null;
    };
    problem.value = null;

    if (!subjectSel.value) return fail('subject', missingMessage);
    if (subjectSel.value === OTHER_SUBJECT) {
      const name = subjectOther.value.trim();
      if (!name) return fail('name', t('tasks.errors.custom_subject_missing'));
      if (name.length > CUSTOM_SUBJECT_MAX_LENGTH) {
        return fail(
          'name',
          t('tasks.errors.custom_subject_too_long', {
            max: CUSTOM_SUBJECT_MAX_LENGTH,
          }),
        );
      }
      const offered = groupSubjectNamed(name);
      return offered
        ? { subjectId: offered.id, courseId: null }
        : { customName: name };
    }
    if (!needsCourse.value) {
      return { subjectId: subjectSel.value, courseId: null };
    }
    return courseSel.value
      ? { subjectId: subjectSel.value, courseId: courseSel.value }
      : fail('course', t('tasks.errors.course_missing'));
  }

  return {
    subjectSel,
    subjectOther,
    courseSel,
    opened,
    ownCourseId,
    fillInOwnCourse,
    fitsDalton,
    selectedSubject,
    needsCourse,
    subjectOptions,
    courseOptions,
    errorOf,
    validSubject,
  };
}

export type SubjectChoice = ReturnType<typeof useSubjectChoice>;
