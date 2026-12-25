<script setup lang="ts">
import { computed } from 'vue';
import { useLongPress } from '@/common/composables/useLongPress';
import { useAddedEntrance } from '@/modules/tasks/composables/useAddedEntrance';
import type { Attachment } from '@/api/files';
import TaskFileThumbnail from './TaskFileThumbnail.vue';

const props = defineProps<{
  files: Attachment[];
  itemId: string;
}>();

const emit = defineEmits<{
  (e: 'open-viewer', index: number): void;
  (e: 'context-menu', event: MouseEvent, file: Attachment): void;
}>();

const { isEntering, handleEntranceEnd } = useAddedEntrance(
  computed(() => props.files.map((file) => file.id)),
);

// One hold is tracked for the whole row and resolved to a tile from the event
// target, so the tiles stay plain markup instead of a component each.
const { handlers: longPressHandlers } = useLongPress(
  (event) => {
    const tile = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '[data-file-index]',
    );

    if (!tile) return;

    const file = props.files[Number(tile.dataset.fileIndex)];

    if (file) emit('context-menu', event, file);
  },
  {
    // Only tiles own a menu; the gaps between them belong to the page.
    within: '[data-file-index]',
    grow: '[data-file-index]',
  },
);
</script>

<template>
  <!-- Columns follow the room the grid gets, not the window, which the
       sidebar shares. -->
  <div class="@container">
    <div
      class="grid grid-cols-2 gap-1 @md:grid-cols-3 @2xl:grid-cols-4"
      :data-task-files="itemId"
      v-on="longPressHandlers"
    >
      <div
        v-for="(file, idx) in files"
        :key="file.id"
        :data-file-index="idx"
        class="long-press-target relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-sm border-none bg-black/[0.12] select-none"
        :class="{ 'animate-enter': isEntering(file.id) }"
        @animationend="handleEntranceEnd($event, file.id)"
      >
        <button
          type="button"
          :aria-label="file.name ?? undefined"
          class="w-full h-full cursor-pointer bg-transparent block touch-target"
          @click.stop="$emit('open-viewer', idx)"
        >
          <TaskFileThumbnail :file="file" />
          <BaseContextMenuArea />
        </button>
      </div>
    </div>
  </div>
</template>
