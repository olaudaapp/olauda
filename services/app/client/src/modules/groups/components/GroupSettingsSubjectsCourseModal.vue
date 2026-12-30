<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import CourseTypePicker from '@/modules/courses/components/CourseTypePicker.vue';
import {
  COURSE_NAME_MAX_LENGTH,
  courseTypeIsSelectable,
  DEFAULT_COURSE_TYPE,
  resolveCourseType,
  type CourseLevelType,
  type SubjectCategory,
} from '@/modules/courses/types';
import { useGroups } from '@/modules/groups/composables/useGroups';
import type { useSubjectAdmin } from '@/modules/groups/composables/useSubjectAdmin';
import type { AdminCourse } from '@/modules/groups/types';

const props = defineProps<{
  open: boolean;
  subjectAdmin: ReturnType<typeof useSubjectAdmin>;
  subjectId: string;
  /** Of the course's subject, which can settle the course's type. */
  category: SubjectCategory;
  /** The course to edit, or null for a new one. */
  course: AdminCourse | null;
}>();
const emit = defineEmits<{ close: [] }>();

const { t } = useI18n();
const { activeGroupType } = useGroups();
const { saving, createCourse, updateCourse } = props.subjectAdmin;

const name = ref('');
const pickedType = ref<CourseLevelType>(DEFAULT_COURSE_TYPE);
const nameInput = useTemplateRef<{ focus: () => void; select: () => void }>(
  'nameInput',
);

watch(
  () => props.open,
  async (open) => {
    if (!open) return;
    const type = props.course?.courseType;
    name.value = props.course?.name ?? '';
    pickedType.value = type && type !== 'zk' ? type : DEFAULT_COURSE_TYPE;
    await nextTick();
    nameInput.value?.focus();
    if (props.course) nameInput.value?.select();
  },
);

const type = computed(() =>
  resolveCourseType(props.category, activeGroupType.value, pickedType.value),
);
const isChanged = computed(
  () =>
    !props.course ||
    name.value.trim() !== props.course.name ||
    type.value !== (props.course.courseType ?? null),
);

async function save() {
  const saved = await (props.course
    ? updateCourse(props.course.id, name.value, type.value)
    : createCourse(props.subjectId, name.value, type.value));
  if (saved) emit('close');
}
</script>

<template>
  <BaseModal
    :title="course ? t('courses.course.edit') : t('courses.course.new')"
    :submit-text="course ? t('common.actions.save') : t('common.actions.add')"
    :open="open"
    :submit="save"
    :loading="saving"
    :requirement="!!name.trim() && isChanged"
    :header-actions="!course"
    @cancel="emit('close')"
  >
    <template #content>
      <BaseFormGroup
        id="course-name"
        :label="t('courses.course.name')"
        required
      >
        <BaseInput
          id="course-name"
          ref="nameInput"
          v-model="name"
          :maxlength="COURSE_NAME_MAX_LENGTH"
          :placeholder="t('courses.course.name')"
          :disabled="saving"
        />
      </BaseFormGroup>
      <!-- A Zusatzkurs subject types its courses itself, and a regular group
           has no course types at all. -->
      <CourseTypePicker
        v-if="courseTypeIsSelectable(category, activeGroupType)"
        v-model="pickedType"
        :disabled="saving"
      />
    </template>
  </BaseModal>
</template>
