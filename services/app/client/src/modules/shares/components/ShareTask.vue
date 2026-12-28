<script setup lang="ts">
import type { SharedTaskDto } from '@/api/schema';
import TaskDescription from '@/modules/tasks/components/TaskDescription.vue';
import TaskMeta from '@/modules/tasks/components/TaskMeta.vue';
import TaskNote from '@/modules/tasks/components/TaskNote.vue';

defineProps<{ task: SharedTaskDto }>();
</script>

<!-- A task as people outside its group see it. -->
<template>
  <article class="flex flex-col gap-6">
    <header>
      <h1 class="mb-1 break-words [overflow-wrap:anywhere]">
        {{ task.title }}
      </h1>
      <TaskMeta
        :item="task"
        :time-zone="task.timeZone"
        show-category
        exact-date
      />
    </header>

    <TaskNote
      v-if="task.editorNote"
      :note="task.editorNote"
      :editing="false"
      :saving="false"
      :can-edit="false"
      model-value=""
    />

    <TaskDescription
      v-if="task.description"
      class="select-text"
      :description="task.description"
    />
  </article>
</template>
