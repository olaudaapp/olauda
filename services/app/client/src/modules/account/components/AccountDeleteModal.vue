<script setup lang="ts">
import { watch } from 'vue';
import { I18nT, useI18n } from 'vue-i18n';
import { useDeleteAccount } from '@/modules/account/composables/useDeleteAccount';

const { t } = useI18n();

const props = defineProps<{
  email: string;
  open: boolean;
}>();

const emit = defineEmits<{
  (e: 'cancel'): void;
  (e: 'deleted'): void;
  (e: 'error', msg: string): void;
}>();

const { understoodChecked, submitting, errorMsg, confirmDelete } =
  useDeleteAccount(emit);

watch(
  () => props.open,
  (open) => {
    if (open) {
      understoodChecked.value = false;
      errorMsg.value = '';
    }
  },
);
</script>

<template>
  <BaseModal
    :title="t('account.delete.title')"
    :submit-text="t('common.actions.delete')"
    :open="open"
    :submit="confirmDelete"
    :loading="submitting"
    :close-button="false"
    danger
    :requirement="understoodChecked"
    :error="errorMsg"
    @cancel="$emit('cancel')"
  >
    <template #content>
      <i18n-t scope="global" keypath="account.delete.description" tag="p">
        <template #email>
          <strong>{{ email }}</strong>
        </template>
      </i18n-t>

      <BaseCheckbox v-model="understoodChecked">
        {{ t('account.delete.confirm') }}
      </BaseCheckbox>
    </template>
  </BaseModal>
</template>
