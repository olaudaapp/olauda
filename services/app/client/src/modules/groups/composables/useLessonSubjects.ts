import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { DALTON_SUBJECT_KEY } from '@/modules/courses/types';
import { subjectLabel } from '@/modules/courses/utils/subjectLabels';
import { useGroups } from '@/modules/groups/composables/useGroups';
import type { AdminSubject, LessonFormTarget } from '@/modules/groups/types';
import { missingSubjectNames } from '@/modules/groups/utils/draftLessons';
import type { Lesson } from '@/modules/schedule/types';
import { findLessonSubject } from '@/modules/schedule/utils/lesson';
import type { EditableScheduleDraft } from './useScheduleDraft';
import type { useSubjectAdmin } from './useSubjectAdmin';
import {
  CUSTOM_SUBJECT_OPTION,
  useSubjectNamePicker,
} from './useSubjectNamePicker';

// Dalton has no subject row and a new subject none yet, so they are told apart
// by values no subject id can take.
const DALTON_LESSON_OPTION = '__dalton__';
const NEW_SUBJECT_PREFIX = 'new:';
/** A subject to be named by hand. */
export const CUSTOM_LESSON_OPTION = '__custom__';

export interface LessonSubjectOption {
  value: string;
  label: string;
  /** Tells the subjects apart that the group only gets with the lesson. */
  hint?: string;
  /** The group's own subject. */
  subject?: AdminSubject;
}

interface LessonSubjectsOptions {
  /** Offers Dalton to a lesson that has it, even after it was turned off. */
  keepsDalton?: boolean;
  /** Whether a lesson's subject is still being typed, so it is none to choose yet. */
  isBeingNamed?: (lesson: Lesson) => boolean;
}

/** What a lesson of a draft can be: the group's subjects, or one it adds. */
export function useLessonSubjects(
  { lessons }: Pick<EditableScheduleDraft, 'lessons'>,
  {
    subjects,
    canEditSubjects,
  }: Pick<ReturnType<typeof useSubjectAdmin>, 'subjects' | 'canEditSubjects'>,
  { keepsDalton, isBeingNamed = () => false }: LessonSubjectsOptions = {},
) {
  const i18n = useI18n();
  const { t, locale } = i18n;
  const te = i18n.te.bind(i18n);
  const { activeGroupDaltonEnabled, activeGroupType } = useGroups();
  const { options: builtInOptions } = useSubjectNamePicker(activeGroupType);

  const byLabel = (a: LessonSubjectOption, b: LessonSubjectOption) =>
    a.label.localeCompare(b.label, locale.value);

  const newOptions = computed<LessonSubjectOption[]>(() => {
    if (!canEditSubjects.value) return [];
    const taken = new Set(subjects.value.map(({ name }) => name));
    // A group without any of its own needs not tell them apart.
    const hint = taken.size
      ? t('schedule.editor.fields.subject.new')
      : undefined;

    // Other lessons of the draft can name subjects that are not built in.
    const named = missingSubjectNames(
      lessons.value.filter((lesson) => !isBeingNamed(lesson)),
      subjects.value,
    );
    const labels = new Map([
      ...named.map((name) => [name, subjectLabel(name, t, te)] as const),
      ...builtInOptions.value
        .filter(({ value }) => value !== CUSTOM_SUBJECT_OPTION)
        .map(({ value, label }) => [value, label] as const),
    ]);
    return [
      ...[...labels]
        .filter(([name]) => !taken.has(name))
        .map(([name, label]) => ({
          label,
          value: `${NEW_SUBJECT_PREFIX}${name}`,
          hint,
        }))
        .sort(byLabel),
      { label: t('common.select.other'), value: CUSTOM_LESSON_OPTION },
    ];
  });

  const options = computed<LessonSubjectOption[]>(() => {
    const own: LessonSubjectOption[] = subjects.value.map((subject) => ({
      label: subjectLabel(subject.name, t, te),
      value: subject.id,
      subject,
    }));
    if (activeGroupDaltonEnabled.value || keepsDalton) {
      own.push({
        label: t(`courses.subjects.${DALTON_SUBJECT_KEY}`),
        value: DALTON_LESSON_OPTION,
      });
    }
    return [...own.sort(byLabel), ...newOptions.value];
  });

  function optionOf(lesson: LessonFormTarget): string {
    if (lesson.isDalton) return DALTON_LESSON_OPTION;
    if (!lesson.subjectId && lesson.subjectName) {
      return `${NEW_SUBJECT_PREFIX}${lesson.subjectName}`;
    }
    return findLessonSubject(lesson, subjects.value)?.id ?? '';
  }

  /**
   * The name of a subject the group does not have yet, which it gets once the
   * draft is saved; for one to be named by hand, what was typed.
   */
  function newNameOf(option: string, typedName = ''): string {
    if (option === CUSTOM_LESSON_OPTION) return typedName;
    return option.startsWith(NEW_SUBJECT_PREFIX)
      ? option.slice(NEW_SUBJECT_PREFIX.length)
      : '';
  }

  /** The group's own subject behind an option, also when only its name says so. */
  function subjectOf(option: string, typedName?: string) {
    const name = newNameOf(option, typedName).toLowerCase();
    return subjects.value.find(
      (subject) => subject.id === option || subject.name.toLowerCase() === name,
    );
  }

  /** What a lesson says of its subject and course, or null without a subject. */
  function fieldsOf(
    option: string,
    {
      typedName,
      course,
    }: { typedName?: string; course?: { id: string; name: string } } = {},
  ) {
    const isDalton = option === DALTON_LESSON_OPTION;
    const subject = subjectOf(option, typedName);
    const subjectName = subject?.name ?? newNameOf(option, typedName);
    if (!isDalton && !subjectName) return null;
    return {
      subjectId: subject?.id ?? null,
      subjectName: isDalton ? null : subjectName,
      courseId: course?.id ?? null,
      courseName: course?.name ?? null,
      isDalton,
    } satisfies Partial<Lesson>;
  }

  return { options, optionOf, newNameOf, subjectOf, fieldsOf };
}
