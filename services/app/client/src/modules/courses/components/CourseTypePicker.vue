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

const { t } = useI18n();

const options = computed(() =>
  SELECTABLE_COURSE_TYPES.map((type) => ({
    value: type,
    label: t(`courses.type_abbreviations.${type}`),
    fullLabel: t(`courses.types.${type}`),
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
