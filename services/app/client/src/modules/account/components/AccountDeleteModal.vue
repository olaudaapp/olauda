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
    :open="open"
    :submit="confirmDelete"
    :loading="submitting"
    :close-button="false"
    danger
    :requirement="understoodChecked"
    :error="errorMsg"
    @cancel="$emit('cancel')"
  >
    <template #title>
      {{ t('account.delete.title') }}
    </template>

    <template #content>
      <i18n-t keypath="account.delete.description" tag="p" class="m-0!">
        <template #email>
          <strong>{{ email }}</strong>
        </template>
      </i18n-t>

      <BaseCheckbox v-model="understoodChecked">
        {{ t('account.delete.confirm') }}
      </BaseCheckbox>
    </template>

    <template #action-text>
      {{ t('common.actions.delete') }}
    </template>
  </BaseModal>
</template>
