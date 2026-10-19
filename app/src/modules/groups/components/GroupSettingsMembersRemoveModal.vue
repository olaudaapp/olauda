<script setup lang="ts">
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps<{
  open: boolean;
  name: string;
}>();

const emit = defineEmits<{
  confirm: [ban: boolean];
  cancel: [];
}>();

const { t } = useI18n();

const ban = ref(false);

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) ban.value = false;
  },
);

function confirm() {
  emit('confirm', ban.value);
}
</script>

<template>
  <BaseModal :open="open" danger :submit="confirm" @cancel="emit('cancel')">
    <template #title>{{ t('groups.members.confirm_remove.title') }}</template>

    <template #content>
      <i18n-t keypath="groups.members.remove_hint" tag="p" class="m-0!">
        <template #name>
          <strong>{{ name }}</strong>
        </template>
      </i18n-t>

      <BaseCheckbox v-model="ban">
        <i18n-t keypath="groups.members.confirm_remove.ban" tag="span">
          <template #name>
            <strong>{{ name }}</strong>
          </template>
        </i18n-t>
      </BaseCheckbox>
    </template>

    <template #action-text>
      {{ t('common.actions.remove') }}
    </template>
  </BaseModal>
</template>
