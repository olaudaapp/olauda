<script setup lang="ts">
import { useId } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  SELECTABLE_COURSE_TYPES,
  type CourseType,
} from '@/modules/courses/types';
import { haptic } from '@/common/utils/haptics';

defineProps<{
  disabled?: boolean;
}>();

const courseType = defineModel<CourseType>({ required: true });

const i18n = useI18n();
const { t } = i18n;
const radioName = useId();

function shortLabel(type: CourseType): string {
  const key = `courses.type_abbreviations.${type}`;
  return i18n.te(key) ? t(key) : type.toUpperCase();
}

function fullLabel(type: CourseType): string {
  const key = `courses.types.${type}`;
  return i18n.te(key) ? t(key) : type.toUpperCase();
}

function select(type: CourseType) {
  if (courseType.value === type) return;
  courseType.value = type;
  haptic('selection');
}
</script>

<template>
  <fieldset class="flex flex-col w-full" :disabled="disabled">
    <legend class="block text-on-ghost-muted text-sm mb-1.5">
      {{ t('courses.course.type') }}
    </legend>
    <div class="@container">
      <div
        class="grid w-full grid-cols-2 gap-1.5 @md:w-fit @md:grid-cols-[repeat(2,--spacing(14))]"
      >
        <label
          v-for="type in SELECTABLE_COURSE_TYPES"
          :key="type"
          class="relative flex h-9 items-center justify-center rounded-full text-sm font-medium select-none transition-hover touch-target after:min-h-12 after:min-w-12 has-focus-visible:ring-2 has-focus-visible:ring-focus"
          :class="[
            courseType === type
              ? ['bg-action text-on-action', !disabled && 'cursor-default']
              : 'bg-ghost-hover text-on-ghost-muted',
            disabled
              ? 'cursor-not-allowed opacity-50'
              : courseType !== type && 'cursor-pointer hover:text-on-ghost',
          ]"
        >
          <input
            type="radio"
            class="sr-only"
            :name="radioName"
            :value="type"
            :checked="courseType === type"
            :aria-label="fullLabel(type)"
            @change="select(type)"
          />
          <span aria-hidden="true">{{ shortLabel(type) }}</span>
        </label>
      </div>
    </div>
  </fieldset>
</template>
