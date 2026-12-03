<script setup lang="ts">
import { CloudOff, Download } from '@lucide/vue';
import { useI18n } from 'vue-i18n';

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
    <BaseEmptyState v-if="kind === 'outdated'" :icon="Download" full-page>
      {{ t('shell.update_required.title') }}
      <template #message>{{ t('shell.update_required.description') }}</template>
    </BaseEmptyState>

    <BaseEmptyState
      v-else
      :icon="CloudOff"
      full-page
      :primary-action="reloadApp"
    >
      {{ t('shell.connection.unreachable.title') }}
      <template #message>{{
        t('shell.connection.unreachable.description')
      }}</template>
      <template #primary-action-label>{{ t('common.actions.retry') }}</template>
    </BaseEmptyState>
  </main>
</template>
