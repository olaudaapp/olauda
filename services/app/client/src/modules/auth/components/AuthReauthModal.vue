<script setup lang="ts">
import { ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { useI18n } from 'vue-i18n';
import { apiErrorMessage } from '@/api/errors';
import { openAccountAction } from '@/modules/auth/utils/accountActions';
import { useReauthModal } from '@/modules/auth/stores/useReauthModal';

const { t } = useI18n();
const modal = useReauthModal();
const { isOpen } = storeToRefs(modal);

const confirming = ref(false);
const error = ref('');

watch(isOpen, (open) => {
  if (open) error.value = '';
});

// The user confirms at the authorization server, which alone sees what
// they enter. The web app leaves for its page and the user repeats the
// action once back; in a native app a cancel leaves this dialog open to try
// again.
async function confirm() {
  if (confirming.value) return;
  confirming.value = true;
  error.value = '';
  try {
    if ((await openAccountAction('confirm')) === 'done') modal.settle(true);
  } catch (err: unknown) {
    error.value = apiErrorMessage(err, t('auth.errors.reauth'));
  } finally {
    confirming.value = false;
  }
}
</script>

<template>
  <BaseModal
    :open="isOpen"
    :submit="confirm"
    :loading="confirming"
    :error="error"
    @cancel="modal.settle(false)"
  >
    <template #title>{{ t('auth.reauth.title') }}</template>

    <template #content>
      <p class="m-0! text-sm/relaxed text-on-ghost-muted">
        {{ t('auth.reauth.description') }}
      </p>
    </template>

    <template #action-text>{{ t('common.actions.continue') }}</template>
  </BaseModal>
</template>
