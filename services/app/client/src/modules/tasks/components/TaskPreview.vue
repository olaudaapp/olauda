<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { StoredFile } from '@/api/files';
import { opensFilesNatively } from '@/common/utils/nativeFiles';
import { useNativeFile } from '@/modules/tasks/composables/useNativeFile';
import { downloadUrl } from '@/modules/tasks/utils/taskFiles';
import TaskFileThumbnail from './TaskFileThumbnail.vue';
import TaskDescription from './TaskDescription.vue';

defineProps<{
  title: string;
  description?: string;
  note?: string;
  attachments?: StoredFile[];
}>();

defineSlots<{
  meta?(): unknown;
  default?(): unknown;
}>();

const { t } = useI18n();
const { open } = useNativeFile();

/** The iOS app shows the file over the page instead of following the link. */
function openNatively(event: MouseEvent, file: StoredFile) {
  if (!opensFilesNatively) return;
  event.preventDefault();
  void open(file);
}
</script>

<!-- A task shown in full for reference outside the task pages, such as in
     reports or as the duplicate a new task may repeat. Nothing in it reacts,
     so it can sit inside any dialog or list. -->
<template>
  <article class="flex flex-col cursor-default">
    <header class="flex flex-col gap-1 mb-3">
      <h3
        class="min-w-0 text-lg/6 overflow-hidden text-ellipsis whitespace-nowrap -my-0.75"
        :title="title"
      >
        {{ title }}
      </h3>
      <slot name="meta" />
    </header>

    <section
      v-if="note"
      class="text-on-ghost text-base pb-2 mb-2 border-b border-ghost-border"
    >
      <div class="font-bold">{{ t('tasks.remark.title') }}</div>
      <!-- prettier-ignore -->
      <div class="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{{ note }}</div>
    </section>

    <TaskDescription
      v-if="description"
      class="select-text"
      :description="description"
    />

    <!-- Columns follow the room the card gets, like the task's own grid.
         Images are the full picture, so it can be opened, saved or copied
         from the browser's own menu; other files open as they were
         uploaded. -->
    <div v-if="attachments?.length" class="@container mt-2">
      <div class="grid grid-cols-3 gap-1 @md:grid-cols-4">
        <a
          v-for="(file, index) in attachments"
          :key="index"
          :href="downloadUrl(file)"
          target="_blank"
          rel="noopener noreferrer"
          class="block aspect-square overflow-hidden rounded-sm bg-black/[0.12]"
          @click="openNatively($event, file)"
        >
          <img
            v-if="file.kind === 'image'"
            :src="file.url"
            class="block h-full w-full object-cover"
            loading="lazy"
            :alt="file.name ?? t('common.preview')"
          />
          <TaskFileThumbnail v-else :file="file" />
        </a>
      </div>
    </div>

    <slot />
  </article>
</template>
