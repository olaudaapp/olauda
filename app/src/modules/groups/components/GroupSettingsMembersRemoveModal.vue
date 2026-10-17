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
    <template #title>{{
      t('groups.settings.members.remove_modal.title')
    }}</template>

    <template #content>
      <i18n-t
        keypath="groups.settings.members.remove_modal.confirm"
        tag="p"
        class="m-0!"
      >
        <template #name>
          <strong>{{ name }}</strong>
        </template>
      </i18n-t>
      <p class="m-0!">
        {{ t('groups.settings.members.remove_modal.rejoin_info') }}
      </p>

      <BaseCheckbox v-model="ban">
        <i18n-t
          keypath="groups.settings.members.remove_modal.ban_checkbox"
          tag="span"
        >
          <template #name>
            <strong>{{ name }}</strong>
          </template>
        </i18n-t>
      </BaseCheckbox>
    </template>

    <template #action-text>
      {{ t('groups.settings.members.remove_modal.submit_button') }}
    </template>
  </BaseModal>
</template>
