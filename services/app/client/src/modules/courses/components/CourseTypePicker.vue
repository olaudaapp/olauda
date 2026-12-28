<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  SELECTABLE_COURSE_TYPES,
  type CourseType,
} from '@/modules/courses/types';

defineProps<{
  disabled?: boolean;
}>();

const courseType = defineModel<CourseType>({ required: true });

const i18n = useI18n();
const { t } = i18n;

function shortLabel(type: CourseType): string {
  const key = `courses.type_abbreviations.${type}`;
  return i18n.te(key) ? t(key) : type.toUpperCase();
}

function fullLabel(type: CourseType): string {
  const key = `courses.types.${type}`;
  return i18n.te(key) ? t(key) : type.toUpperCase();
}

const options = computed(() =>
  SELECTABLE_COURSE_TYPES.map((type) => ({
    value: type,
    label: shortLabel(type),
    fullLabel: fullLabel(type),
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
