<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { usePasskeyRegistration } from '@/modules/account/composables/usePasskeyRegistration';

const props = defineProps<{
  handleFailure: (err: unknown) => Promise<boolean>;
}>();

const emit = defineEmits<{
  done: [];
  cancel: [];
}>();

const { t } = useI18n();
const { supported, adding, error, add } = usePasskeyRegistration(
  () => emit('done'),
  props.handleFailure,
);
</script>

<template>
  <BaseForm
    :submit="add"
    :cancel="() => emit('cancel')"
    :loading="adding"
    :requirement="supported"
    :error="error"
  >
    <template #content>
      <p class="m-0! text-sm/relaxed text-on-ghost-muted">
        {{
          supported
            ? t('account.passkeys.description')
            : t('account.passkeys.unsupported')
        }}
      </p>
    </template>
    <template #action-text>{{ t('account.actions.add_passkey') }}</template>
  </BaseForm>
</template>
