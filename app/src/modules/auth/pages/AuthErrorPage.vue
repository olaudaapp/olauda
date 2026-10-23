<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { CircleAlert } from '@lucide/vue';

/** Where the app lives, to start a sign-in from again. */
const APP_URL: string = import.meta.env.VITE_APP_URL || '/';

const { t } = useI18n();
const route = useRoute();

// The authorization server sends a request here that it can't answer to
// its client: one that took too long, or one for a client it doesn't know.
const expired = computed(() => route.query.reason === 'request_expired');

function openApp(): void {
  window.location.assign(APP_URL);
}
</script>

<template>
  <div class="w-full max-w-105" role="alert">
    <BaseEmptyState :icon="CircleAlert" full-page :primary-action="openApp">
      {{
        expired
          ? t('auth.sign_in_unavailable.title_expired')
          : t('auth.sign_in_unavailable.title')
      }}
      <template #message>{{
        expired
          ? t('auth.sign_in_unavailable.description_expired')
          : t('auth.sign_in_unavailable.description')
      }}</template>
      <template #primary-action-label>{{
        t('auth.actions.open_olauda')
      }}</template>
    </BaseEmptyState>
  </div>
</template>
