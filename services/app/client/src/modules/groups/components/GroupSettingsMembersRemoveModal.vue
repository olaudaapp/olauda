<script setup lang="ts">
import { I18nT, useI18n } from 'vue-i18n';
import { useNativePresentation } from '@/common/composables/useNativePresentation';
import { showNativeAlert } from '@/common/utils/nativeSheet';

const props = defineProps<{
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

// The iOS app asks with the system's alert, which shows the name unbolded.
const { webOpen } = useNativePresentation(
  () => props.open,
  async () => {
    const action = await showNativeAlert({
      title: t('groups.members.confirm_remove.title'),
      message: t('groups.members.remove_hint', { name: props.name }),
      actions: [
        {
          id: 'remove',
          title: t('common.actions.remove'),
          style: 'destructive',
        },
        {
          id: 'ban',
          title: t('groups.actions.remove_and_ban'),
          style: 'destructive',
        },
        { id: 'cancel', title: t('common.actions.cancel'), style: 'cancel' },
      ],
    });
    if (action === 'remove') emit('confirm', false);
    else if (action === 'ban') emit('confirm', true);
    else emit('cancel');
  },
);
</script>

<template>
  <BaseModal
    :open="webOpen"
    danger
    :close-button="false"
    :submit="remove"
    @cancel="emit('cancel')"
  >
    <template #title>{{ t('groups.members.confirm_remove.title') }}</template>

    <template #content>
      <i18n-t keypath="groups.members.remove_hint" tag="p" class="m-0!">
        <template #name>
          <strong>{{ name }}</strong>
        </template>
      </i18n-t>
    </template>

    <template #alternative-action>
      <BaseButton
        type="button"
        variant="danger"
        form
        @click="emit('confirm', true)"
      >
        {{ t('groups.actions.remove_and_ban') }}
      </BaseButton>
    </template>

    <template #action-text>
      {{ t('common.actions.remove') }}
    </template>
  </BaseModal>
</template>
