<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import AccountRecoveryCodes from './AccountRecoveryCodes.vue';

const props = defineProps<{
  handleFailure: (err: unknown) => Promise<boolean>;
}>();

const emit = defineEmits<{
  done: [];
  cancel: [];
}>();

const { t } = useI18n();

const codes = ref<string[] | null>(null);
const creating = ref(false);
const error = ref('');

async function create() {
  if (creating.value) return;
  creating.value = true;
  error.value = '';
  try {
    const result = await unwrap(
      api.POST('/auth/account-action/recovery-codes'),
    );
    codes.value = result.recoveryCodes;
  } catch (err: unknown) {
    if (await props.handleFailure(err)) return;
    error.value = apiErrorMessage(
      err,
      t('account.errors.regenerate_recovery_codes'),
    );
  } finally {
    creating.value = false;
  }
}
</script>

<template>
  <AccountRecoveryCodes v-if="codes" :codes="codes" @done="emit('done')" />

  <BaseForm
    v-else
    :submit="create"
    :cancel="() => emit('cancel')"
    :loading="creating"
    :error="error"
  >
    <template #content>
      <p class="m-0! text-sm/relaxed text-on-ghost-muted">
        {{ t('account.recovery_codes.renew_description') }}
      </p>
    </template>
    <template #action-text>
      {{ t('account.actions.regenerate_recovery_codes') }}
    </template>
  </BaseForm>
</template>
