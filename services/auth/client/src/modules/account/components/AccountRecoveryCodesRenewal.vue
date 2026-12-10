<script setup lang="ts">
import { onMounted, ref } from 'vue';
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

onMounted(create);
</script>

<template>
  <AccountRecoveryCodes v-if="codes" :codes="codes" @done="emit('done')" />

  <div v-else-if="creating" class="flex justify-center py-8">
    <BaseSpinner />
  </div>

  <div v-else class="flex flex-col gap-4">
    <BaseFormContent :error="error" />
    <BaseRow justify="end">
      <BaseButton surface variant="ghost" @click="emit('cancel')">
        {{ t('common.actions.cancel') }}
      </BaseButton>
      <BaseButton variant="action" @click="create">
        {{ t('common.actions.retry') }}
      </BaseButton>
    </BaseRow>
  </div>
</template>
