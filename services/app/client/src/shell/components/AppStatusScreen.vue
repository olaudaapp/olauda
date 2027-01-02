<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { DownloadIcon, UnreachableIcon } from '@/common/icons';

defineProps<{
  kind: 'outdated' | 'unreachable';
}>();

const { t } = useI18n();

function reloadApp() {
  window.location.reload();
}
</script>

<template>
  <main class="flex flex-1 items-center justify-center px-4">
    <BaseEmptyState
      v-if="kind === 'outdated'"
      :message="t('shell.update_required.description')"
      :icon="DownloadIcon"
      full-page
    >
      {{ t('shell.update_required.title') }}
    </BaseEmptyState>

    <BaseEmptyState
      v-else
      :message="t('shell.connection.unreachable.description')"
      :primary-label="t('common.actions.retry')"
      :icon="UnreachableIcon"
      full-page
      :primary-action="reloadApp"
    >
      {{ t('shell.connection.unreachable.title') }}
    </BaseEmptyState>
  </main>
</template>
