<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { SharedNoteDto } from '@/api/schema';
import { subjectLabel } from '@/modules/courses/utils/subjectLabels';
import TaskDescription from '@/modules/tasks/components/TaskDescription.vue';

defineProps<{ note: SharedNoteDto }>();

const i18n = useI18n();
const t = i18n.t.bind(i18n);
const te = i18n.te.bind(i18n);
</script>

<!-- A note as people outside its group see it. -->
<template>
  <article class="flex flex-col gap-6">
    <header>
      <h1 class="mb-1 break-words [overflow-wrap:anywhere]">
        {{ note.title }}
      </h1>
      <p class="m-0">{{ subjectLabel(note.subjectName, t, te) }}</p>
    </header>

    <TaskDescription
      v-if="note.content"
      class="select-text"
      :description="note.content"
    />
  </article>
</template>
