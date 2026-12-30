<script setup lang="ts">
import type { StoredFile } from '@/api/files';
import TaskFileThumbnail from '@/modules/tasks/components/TaskFileThumbnail.vue';
import { downloadUrl } from '@/modules/tasks/utils/taskFiles';

defineProps<{ file: StoredFile }>();
</script>

<!-- A file reported on its own. It is what the decision is about, so it shows
     large instead of sitting among a task's files. -->
<template>
  <a
    :href="downloadUrl(file)"
    target="_blank"
    rel="noopener noreferrer"
    class="block w-fit max-w-full overflow-hidden rounded-xl bg-ghost-hover"
    title="Open the file"
  >
    <img
      v-if="file.kind === 'image'"
      :src="file.url"
      class="max-h-80 min-h-24 max-w-full object-contain"
      loading="lazy"
      :alt="file.name ?? 'Reported file'"
    />
    <TaskFileThumbnail v-else :file="file" class="size-48" />
  </a>
</template>
