<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { StoredFile } from '@/api/files';
import TaskFileThumbnail from '@/modules/tasks/components/TaskFileThumbnail.vue';
import { downloadUrl } from '@/modules/tasks/utils/taskFiles';

defineProps<{ file: StoredFile }>();

const { t } = useI18n();
</script>

<!-- A file reported on its own. It is what the decision is about, so it leads
     the card at full width instead of sitting among a task's files. -->
<template>
  <a
    :href="downloadUrl(file)"
    target="_blank"
    rel="noopener noreferrer"
    class="block aspect-square overflow-hidden rounded-xl bg-ghost-hover"
  >
    <img
      v-if="file.kind === 'image'"
      :src="file.url"
      class="size-full object-contain"
      loading="lazy"
      :alt="file.name ?? t('common.preview')"
    />
    <TaskFileThumbnail v-else :file="file" />
  </a>
</template>
