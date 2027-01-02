<script setup lang="ts">
import { watch } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { UnreachableIcon } from '@/common/icons';
import { useAccessStatus } from '@/modules/auth/composables/useAccessStatus';

const router = useRouter();
const { t } = useI18n();
const { shutdown } = useAccessStatus();

// The page only exists during shutdown; once it ends, signing in works again.
watch(shutdown, (isDown) => {
  if (!isDown) void router.replace({ name: 'login' });
});

function navigateToLogin() {
  void router.push({ name: 'login' });
}
</script>

<template>
  <div class="w-full max-w-105" role="status" aria-live="polite">
    <BaseEmptyState
      :message="t('auth.maintenance.description')"
      :primary-label="t('auth.actions.go_to_sign_in')"
      :icon="UnreachableIcon"
      full-page
      :primary-action="navigateToLogin"
    >
      {{ t('auth.maintenance.title') }}
    </BaseEmptyState>
  </div>
</template>
