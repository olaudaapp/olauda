<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation } from '@tanstack/vue-query';
import { Camera, Trash2, Upload } from '@lucide/vue';
import { uploadGroupAvatar, type GroupAvatarUpload } from '@/api/files';
import { apiErrorMessage } from '@/api/errors';
import { useToast } from '@/common/composables/useToast';
import GroupAvatarCropModal from './GroupAvatarCropModal.vue';

// The classes place the menu at the picture it belongs to.
defineOptions({ inheritAttrs: false });

const props = defineProps<{
  open: boolean;
  /** Missing while the group is still being created. */
  groupId?: string;
  hasPicture: boolean;
  /** Takes the uploaded picture; the menu stays busy until it is done. */
  save: (upload: GroupAvatarUpload) => Promise<void> | void;
}>();

const emit = defineEmits<{ close: []; remove: [] }>();

/** Uploading or saving a picture; the owner shows it on the picture. */
const busy = defineModel<boolean>('busy', { default: false });

const { t } = useI18n();
const toast = useToast();

const fileInputRef = ref<HTMLInputElement | null>(null);
const cameraInputRef = ref<HTMLInputElement | null>(null);
const cropSource = ref('');
const cropping = ref(false);

const avatarUpload = useMutation({
  mutationFn: (image: Blob) => uploadGroupAvatar(image, props.groupId),
});

function choose(input: HTMLInputElement | null) {
  emit('close');
  input?.click();
}

function remove() {
  emit('close');
  emit('remove');
}

function onFileSelected(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;

  if (!file.type.startsWith('image/')) {
    toast.error(t('groups.errors.picture_invalid'));
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    cropSource.value = reader.result as string;
    cropping.value = true;
  };
  reader.onerror = () => toast.error(t('groups.errors.read_picture'));
  reader.readAsDataURL(file);
}

async function onCropConfirmed(blob: Blob) {
  cropping.value = false;
  busy.value = true;

  try {
    await props.save(await avatarUpload.mutateAsync(blob));
  } catch (e) {
    toast.error(apiErrorMessage(e, t('groups.errors.upload_picture')));
  } finally {
    busy.value = false;
  }
}
</script>

<!-- The picture's menu, with everything that turns a chosen photo into an
     uploaded group picture: the file pickers and the crop dialog. -->
<template>
  <BaseMenu
    v-bind="$attrs"
    :open="open"
    :title="t('groups.fields.picture.label')"
    @close="emit('close')"
    @click.stop
  >
    <BaseMenuButton
      :icon="Upload"
      :disabled="busy"
      @click="choose(fileInputRef)"
    >
      {{ t('groups.actions.upload_picture') }}
    </BaseMenuButton>

    <BaseMenuButton
      :icon="Camera"
      :disabled="busy"
      @click="choose(cameraInputRef)"
    >
      {{ t('groups.actions.take_photo') }}
    </BaseMenuButton>

    <BaseMenuDivider v-if="hasPicture" />

    <BaseMenuButton
      v-if="hasPicture"
      danger
      :icon="Trash2"
      :disabled="busy"
      @click="remove"
    >
      {{ t('groups.actions.delete_picture') }}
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

  <GroupAvatarCropModal
    :open="cropping"
    :image-src="cropSource"
    @cancel="cropping = false"
    @confirm="onCropConfirmed"
  />
</template>
