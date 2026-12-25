<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { StoredFile, StoredPdf } from '@/api/files';
import TaskFileDownload from './TaskFileDownload.vue';

const props = defineProps<{
  pdf: StoredPdf;
  /** The file as it was uploaded, which for a document is not the PDF. */
  file: StoredFile;
}>();

// The pages keep their touches to themselves, so a tap on them is passed on
// as `tap`: it is the only way a phone brings faded controls back.
const emit = defineEmits<{ tap: [] }>();

const { t } = useI18n();

// Pages share the first page's shape in nearly every PDF, which reserves
// their room before they load, so the column does not jump while scrolling.
const pageAspect = computed(() =>
  props.pdf.width && props.pdf.height
    ? `${props.pdf.width} / ${props.pdf.height}`
    : undefined,
);
</script>

<!-- A PDF read page by page, each page an image the server signed. It scrolls
     on its own, so the viewer's swipes stay outside of it. -->
<template>
  <div
    class="h-full w-full max-w-3xl overflow-y-auto overscroll-contain"
    @click.stop="emit('tap')"
    @touchstart.stop
    @touchmove.stop
    @touchend.stop
    @touchcancel.stop
  >
    <div
      class="flex flex-col items-center gap-3 pt-12 pb-[calc(max(--spacing(4),env(safe-area-inset-bottom))+--spacing(12))]"
    >
      <img
        v-for="(url, index) in pdf.pageUrls"
        :key="url"
        :src="url"
        :alt="t('tasks.files.page', { page: index + 1 })"
        :style="{ aspectRatio: pageAspect }"
        class="block w-full rounded-lg bg-white object-contain"
        loading="lazy"
        draggable="false"
      />

      <p
        v-if="pdf.pagesOmitted"
        class="max-w-sm text-center text-sm text-white"
      >
        {{ t('tasks.files.pages_omitted', pdf.pageUrls.length) }}
      </p>

      <TaskFileDownload
        :file="file"
        class="bg-black/60 text-white backdrop-blur-xs transition-hover hover:bg-black/40 active:bg-black/40 press:bg-black/75"
      />
    </div>
  </div>
</template>
