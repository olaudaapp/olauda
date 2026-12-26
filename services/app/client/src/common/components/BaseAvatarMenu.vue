<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { Camera, Trash2, Upload } from '@lucide/vue';
import { useToast } from '@/common/composables/useToast';
import { loadPicture, type LoadedPicture } from '@/common/utils/cropPicture';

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
const toast = useToast();

const fileInputRef = ref<HTMLInputElement | null>(null);
const cameraInputRef = ref<HTMLInputElement | null>(null);
const chosen = shallowRef<LoadedPicture | null>(null);
const cropping = ref(false);

function openPicker(input: HTMLInputElement | null) {
  emit('close');
  input?.click();
}

function remove() {
  emit('close');
  emit('remove');
}

/** Kept until the next one, since the dialog still shows it while it closes. */
function forgetChosen() {
  if (chosen.value) URL.revokeObjectURL(chosen.value.url);
  chosen.value = null;
}
onBeforeUnmount(forgetChosen);

async function onFileSelected(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  // Or choosing the same file again would change nothing.
  input.value = '';
  if (!file) return;

  try {
    const picture = await loadPicture(file);
    forgetChosen();
    chosen.value = picture;
    cropping.value = true;
  } catch {
    toast.error(t('common.errors.open_picture'));
  }
}

function onCropped(image: Blob) {
  cropping.value = false;
  emit('choose', image);
}
</script>

<!-- An avatar's menu, with everything that turns a chosen photo into a picture
     for it: the file pickers and the crop dialog. -->
<template>
  <BaseMenu
    v-bind="$attrs"
    :open="open"
    :title="title"
    @close="emit('close')"
    @click.stop
  >
    <BaseMenuButton
      :icon="Upload"
      :disabled="disabled"
      @click="openPicker(fileInputRef)"
    >
      {{ t('common.actions.upload_picture') }}
    </BaseMenuButton>

    <BaseMenuButton
      :icon="Camera"
      :disabled="disabled"
      @click="openPicker(cameraInputRef)"
    >
      {{ t('common.actions.take_photo') }}
    </BaseMenuButton>

    <BaseMenuDivider v-if="hasPicture" />

    <BaseMenuButton
      v-if="hasPicture"
      danger
      :icon="Trash2"
      :disabled="disabled"
      @click="remove"
    >
      {{ t('common.actions.delete_picture') }}
    </BaseMenuButton>
  </BaseMenu>

  <input
    ref="fileInputRef"
    type="file"
    accept="image/*"
    class="hidden"
    @change="onFileSelected"
  />

  <input
    ref="cameraInputRef"
    type="file"
    accept="image/*"
    capture="user"
    class="hidden"
    @change="onFileSelected"
  />

  <BaseCropModal
    :open="cropping"
    :picture="chosen"
    @cancel="cropping = false"
    @confirm="onCropped"
  />
</template>
