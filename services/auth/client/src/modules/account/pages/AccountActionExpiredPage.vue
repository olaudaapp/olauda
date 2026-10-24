<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { CircleAlert } from '@lucide/vue';

/** Where the app lives, to start the change from again. */
const APP_URL: string = import.meta.env.VITE_APP_URL || '/';

const { t } = useI18n();

// A window the app opened goes back to it; any other opens the app.
function openApp(): void {
  if (window.opener) window.close();
  else window.location.assign(APP_URL);
}
</script>

<template>
  <div class="w-full max-w-105" role="alert">
    <BaseEmptyState :icon="CircleAlert" full-page :primary-action="openApp">
      {{ t('account.expired.title') }}
      <template #message>{{ t('account.expired.description') }}</template>
      <template #primary-action-label>{{
        t('auth.actions.open_olauda')
      }}</template>
    </BaseEmptyState>
  </div>
</template>
