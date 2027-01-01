<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useToast } from '@/common/composables/useToast';
import { loadPicture, type LoadedPicture } from '@/common/utils/cropPicture';

defineProps<{
  /** Crops above a fullscreen overlay; see BaseModal. */
  elevated?: boolean;
}>();

const emit = defineEmits<{
  /** A picture was chosen and cropped. */
  choose: [image: Blob];
}>();

const { t } = useI18n();
const toast = useToast();

const fileInput = useTemplateRef<HTMLInputElement>('fileInput');
const cameraInput = useTemplateRef<HTMLInputElement>('cameraInput');
const chosen = shallowRef<LoadedPicture | null>(null);
const cropping = ref(false);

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

defineExpose({
  upload: () => fileInput.value?.click(),
  takePhoto: () => cameraInput.value?.click(),
});
</script>

<!-- Everything that turns a chosen photo into a picture for an avatar: the file
     pickers and the crop dialog. -->
<template>
  <input
    ref="fileInput"
    type="file"
    accept="image/*"
    class="hidden"
    @change="onFileSelected"
  />

  <input
    ref="cameraInput"
    type="file"
    accept="image/*"
    capture="user"
    class="hidden"
    @change="onFileSelected"
  />

  <BaseCropModal
    :open="cropping"
    :picture="chosen"
    :elevated="elevated"
    @cancel="cropping = false"
    @confirm="onCropped"
  />
</template>
