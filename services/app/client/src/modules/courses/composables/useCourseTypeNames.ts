import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useI18n } from 'vue-i18n';
import type { CourseLevelType, CourseType } from '@/modules/courses/types';
import {
  courseOptionLabel,
  courseTypeHint,
} from '@/modules/courses/utils/subjectLabels';
import { useGroups } from '@/modules/groups/composables/useGroups';

/** What the types of courses are called where the group's school is. */
export function useCourseTypeNames(groupId: MaybeRefOrGetter<string>) {
  const i18n = useI18n();
  const { t } = i18n;
  const te = i18n.te.bind(i18n);
  const { findGroup } = useGroups();

  const names = computed(() => findGroup(toValue(groupId))?.courseNames);

  return {
    courseNames: names,
    /** As short as the state writes it, such as "GK". */
    typeHint: (type: CourseType | null | undefined) =>
      courseTypeHint(type, names.value, t),
    /** Written out, such as "Basic course (GK)". */
    typeName: (type: CourseLevelType) =>
      names.value && t(`courses.types.${names.value.levels}.${type}`),
    optionLabel: (course: Parameters<typeof courseOptionLabel>[0]) =>
      courseOptionLabel(course, names.value, t, te),
  };
}
