<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { Download, FileText } from '@lucide/vue';
import type { StoredFile } from '@/api/files';
import { opensFilesNatively } from '@/common/utils/nativeFiles';
import { useNativeFile } from '@/modules/tasks/composables/useNativeFile';
import { downloadUrl } from '@/modules/tasks/utils/taskFiles';

defineProps<{ file: StoredFile }>();

const { t } = useI18n();
const { loading, open } = useNativeFile();
</script>

<!-- The file as it was uploaded: a download, or in the iOS app the system's
     own view of it. What is around it decides how it looks. -->
<template>
  <button
    v-if="opensFilesNatively"
    type="button"
    class="relative flex cursor-pointer items-center gap-2 rounded-full border-0 px-4 py-2 text-sm font-semibold"
    :aria-busy="loading"
    @click.stop="open(file)"
  >
    <slot></slot>
    <BaseSpinner v-if="loading" size="18px" color="currentColor" />
    <FileText v-else :size="18" />
    {{ t('common.actions.open') }}
  </button>
  <a
    v-else
    :href="downloadUrl(file)"
    download
    class="relative flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold no-underline"
    @click.stop
  >
    <slot></slot>
    <Download :size="18" />
    {{ t('common.actions.download') }}
  </a>
</template>
