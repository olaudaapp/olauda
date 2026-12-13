<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { TaskCategoryTab, TaskType } from '@/modules/tasks/types';

defineProps<{ daltonEnabled: boolean; personalizationEnabled: boolean }>();
const allCourses = defineModel<boolean>('allCourses', { required: true });
const category = defineModel<TaskCategoryTab>('category', { required: true });
const type = defineModel<TaskType | ''>('type', { required: true });
const archived = defineModel<boolean>('archived', { required: true });
const { t } = useI18n();

function toggleDalton() {
  const active = type.value === 'dalton';
  category.value = 'all';
  type.value = active ? '' : 'dalton';
}

function toggleExams() {
  category.value = category.value === 'exam' ? 'all' : 'exam';
  type.value = '';
}
</script>

<template>
  <div
    role="group"
    :aria-label="t('tasks.filters.title')"
    class="flex flex-wrap gap-2"
  >
    <BaseButton
      v-if="daltonEnabled"
      size="sm"
      surface
      :variant="type === 'dalton' ? 'action' : 'ghost'"
      :aria-pressed="type === 'dalton'"
      @click="toggleDalton"
    >
      {{ t('tasks.types.dalton') }}
    </BaseButton>
    <BaseButton
      size="sm"
      surface
      :variant="category === 'exam' ? 'action' : 'ghost'"
      :aria-pressed="category === 'exam'"
      @click="toggleExams"
    >
      {{ t('tasks.filters.categories.exam') }}
    </BaseButton>
    <BaseButton
      size="sm"
      surface
      :variant="archived ? 'action' : 'ghost'"
      :aria-pressed="archived"
      @click="archived = !archived"
    >
      {{ t('tasks.filters.archive') }}
    </BaseButton>
    <BaseButton
      v-if="personalizationEnabled"
      size="sm"
      surface
      :variant="allCourses ? 'action' : 'ghost'"
      :aria-pressed="allCourses"
      @click="allCourses = !allCourses"
    >
      {{ t('tasks.filters.all_courses') }}
    </BaseButton>
    <slot />
  </div>
</template>
