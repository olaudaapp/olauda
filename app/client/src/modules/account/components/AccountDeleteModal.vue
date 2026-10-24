<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useDeleteAccount } from '@/modules/account/composables/useDeleteAccount';

const { t } = useI18n();

defineProps<{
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
</script>

<template>
  <BaseModal
    :open="open"
    :submit="confirmDelete"
    :loading="submitting"
    danger
    :requirement="understoodChecked"
    :error="errorMsg"
    @cancel="$emit('cancel')"
  >
    <template #title>
      {{ t('account.delete.title') }}
    </template>

    <template #content>
      <div class="bg-danger-hover border border-danger rounded-xl px-3 py-2">
        <strong class="font-sans text-lg text-danger block mb-2">{{
          t('account.delete.warning')
        }}</strong>
        <div class="text-sm text-on-ghost font-bold">
          {{ t('auth.fields.email.label') }}: {{ email }}
        </div>
        <p class="text-sm/relaxed text-on-ghost">
          {{ t('account.delete.description') }}
        </p>
      </div>

      <BaseCheckbox v-model="understoodChecked">
        {{ t('account.delete.confirm') }}
      </BaseCheckbox>
    </template>

    <template #action-text>
      {{ t('common.actions.delete') }}
    </template>
  </BaseModal>
</template>
