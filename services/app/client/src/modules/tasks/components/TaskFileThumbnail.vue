<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { StoredFile } from '@/api/files';
import {
  DocumentIcon,
  PresentationIcon,
  SpreadsheetIcon,
} from '@/common/icons';

const props = withDefaults(
  defineProps<{
    file: StoredFile;
    showBadge?: boolean;
  }>(),
  {
    showBadge: true,
  },
);

const { t } = useI18n();

const DOCUMENT_BADGES = {
  docx: {
    label: 'DOCX',
    icon: DocumentIcon,
    background: 'from-docx to-docx-shade',
  },
  pptx: {
    label: 'PPTX',
    icon: PresentationIcon,
    background: 'from-pptx to-pptx-shade',
  },
  xlsx: {
    label: 'XLSX',
    icon: SpreadsheetIcon,
    background: 'from-xlsx to-xlsx-shade',
  },
} as const;
const PDF_BADGE = { label: 'PDF', icon: DocumentIcon } as const;
const FALLBACK_BACKGROUND = 'from-document to-document-shade';

const preview = computed(() => props.file.previewUrl ?? null);
const documentBadge = computed(() =>
  props.file.kind === 'document' ? DOCUMENT_BADGES[props.file.format] : null,
);
const fileBadge = computed(() =>
  props.file.kind === 'pdf' ? PDF_BADGE : documentBadge.value,
);
</script>

<template>
  <span class="relative block size-full select-none">
    <img
      v-if="preview"
      :src="preview"
      class="block size-full object-cover [pointer-events:none]"
      loading="lazy"
      draggable="false"
      :alt="t('common.preview')"
    />
    <span
      v-else
      class="flex flex-col items-center justify-center size-full text-white p-3 text-center bg-linear-to-br"
      :class="documentBadge?.background ?? FALLBACK_BACKGROUND"
    >
      <component
        :is="fileBadge?.icon ?? DocumentIcon"
        :size="32"
        class="mb-1.5 drop-shadow-glyph opacity-90"
      />
      <span v-if="fileBadge" class="text-sm font-bold">{{
        fileBadge.label
      }}</span>
      <span
        class="text-xs text-white opacity-75 max-w-full truncate px-1"
        :title="file.name ?? undefined"
        >{{ file.name || t('tasks.files.document') }}</span
      >
    </span>

    <span
      v-if="showBadge && fileBadge && preview"
      class="absolute top-1 left-1 flex items-center gap-1.5 bg-black/40 border border-white/10 text-white p-1.5 pr-2 rounded-md text-sm/4 font-semibold pointer-events-none backdrop-blur-sm"
    >
      <component :is="fileBadge.icon" :size="16" class="text-white" />
      <span>{{ fileBadge.label }}</span>
    </span>
  </span>
</template>
