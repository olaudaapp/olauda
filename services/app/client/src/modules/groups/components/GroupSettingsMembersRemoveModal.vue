<script setup lang="ts">
import { I18nT, useI18n } from 'vue-i18n';

defineProps<{
  open: boolean;
  name: string;
}>();

const emit = defineEmits<{
  confirm: [ban: boolean];
  cancel: [];
}>();

const { t } = useI18n();

function remove() {
  emit('confirm', false);
}
</script>

<template>
  <BaseModal
    :title="t('groups.members.confirm_remove.title')"
    :submit-text="t('common.actions.remove')"
    :open="open"
    danger
    :close-button="false"
    :submit="remove"
    @cancel="emit('cancel')"
  >
    <template #content>
      <i18n-t scope="global" keypath="groups.members.remove_hint" tag="p">
        <template #name>
          <strong>{{ name }}</strong>
        </template>
      </i18n-t>
    </template>

    <template #alternative-action>
      <BaseButton variant="danger" form @click="emit('confirm', true)">
        {{ t('groups.actions.remove_and_ban') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
