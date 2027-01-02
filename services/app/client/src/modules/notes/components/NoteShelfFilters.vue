<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { NearExam } from '@/modules/notes/utils/examNotes';

defineProps<{ hasLastExam: boolean }>();
/** The exam whose notes show, or undefined for all notes. */
const exam = defineModel<NearExam>('exam');
const { t } = useI18n();

function toggle(chosen: NearExam) {
  exam.value = exam.value === chosen ? undefined : chosen;
}
</script>

<template>
  <div
    role="group"
    :aria-label="t('tasks.filters.title')"
    class="flex flex-wrap gap-2"
  >
    <BaseButton size="sm" :pressed="exam === 'next'" @click="toggle('next')">
      {{ t('notes.filters.next_exam') }}
    </BaseButton>
    <BaseButton
      v-if="hasLastExam"
      size="sm"
      :pressed="exam === 'last'"
      @click="toggle('last')"
    >
      {{ t('notes.filters.last_exam') }}
    </BaseButton>
  </div>
</template>
