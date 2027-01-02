<script setup lang="ts">
import { useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { CameraIcon, DeleteIcon, UploadIcon } from '@/common/icons';
import type BaseAvatarInput from './BaseAvatarInput.vue';

// The classes place the menu at the picture it belongs to.
defineOptions({ inheritAttrs: false });

defineProps<{
  open: boolean;
  title: string;
  hasPicture: boolean;
  disabled: boolean;
}>();

const emit = defineEmits<{
  close: [];
  remove: [];
  /** A picture was chosen and cropped. */
  choose: [image: Blob];
}>();

const { t } = useI18n();

const input = useTemplateRef<InstanceType<typeof BaseAvatarInput>>('input');

function upload() {
  emit('close');
  input.value?.upload();
}

function takePhoto() {
  emit('close');
  input.value?.takePhoto();
}

function remove() {
  emit('close');
  emit('remove');
}
</script>

<template>
  <BaseMenu
    v-bind="$attrs"
    :open="open"
    :title="title"
    @close="emit('close')"
    @click.stop
  >
    <BaseMenuButton :icon="UploadIcon" :disabled="disabled" @click="upload">
      {{ t('common.actions.upload_picture') }}
    </BaseMenuButton>

    <BaseMenuButton :icon="CameraIcon" :disabled="disabled" @click="takePhoto">
      {{ t('common.actions.take_photo') }}
    </BaseMenuButton>

    <BaseMenuDivider v-if="hasPicture" />

    <BaseMenuButton
      v-if="hasPicture"
      danger
      :icon="DeleteIcon"
      :disabled="disabled"
      @click="remove"
    >
      {{ t('common.actions.delete_picture') }}
    </BaseMenuButton>
  </BaseMenu>

  <BaseAvatarInput ref="input" @choose="emit('choose', $event)" />
</template>
