<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { AccountActionStateDto } from '@/api/schema';
import AuthGoogleIcon from '@/modules/auth/components/AuthGoogleIcon.vue';

defineProps<{
  state: AccountActionStateDto;
}>();

const emit = defineEmits<{
  cancel: [];
}>();

const { t } = useI18n();
const leaving = ref(false);

// A full navigation: the server sends the browser to Google, and Google back
// to this page with the result in the query.
function link(): void {
  leaving.value = true;
  window.location.assign('/auth/account-action/google/link');
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <p class="m-0! text-sm/relaxed text-on-ghost-muted">
      {{
        state.methods.google
          ? t('account.google.linked')
          : t('account.google.description')
      }}
    </p>
    <BaseButton
      v-if="!state.methods.google"
      type="button"
      variant="action"
      full
      :icon="AuthGoogleIcon"
      :loading="leaving"
      @click="link"
    >
      {{ t('account.actions.link_google') }}
    </BaseButton>
    <BaseButton
      type="button"
      surface
      variant="ghost"
      full
      @click="emit('cancel')"
    >
      {{ t('common.actions.cancel') }}
    </BaseButton>
  </div>
</template>
