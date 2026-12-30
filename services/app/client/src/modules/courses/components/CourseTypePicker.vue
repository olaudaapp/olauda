<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useCourseTypeNames } from '@/modules/courses/composables/useCourseTypeNames';
import {
  SELECTABLE_COURSE_TYPES,
  type CourseLevelType,
} from '@/modules/courses/types';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';

defineProps<{
  disabled?: boolean;
}>();

const courseType = defineModel<CourseLevelType>({ required: true });

const { t } = useI18n();
const { typeHint, typeName } = useCourseTypeNames(useGroupPageId());

const options = computed(() =>
  SELECTABLE_COURSE_TYPES.map((type) => ({
    value: type,
    label: typeHint(type) ?? '',
    fullLabel: typeName(type),
  })),
);
</script>

<template>
  <BaseRadioGroup
    v-model="courseType"
    :label="t('courses.course.type')"
    :options="options"
    :disabled="disabled"
  />
</template>
