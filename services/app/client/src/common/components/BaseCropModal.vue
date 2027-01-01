<script setup lang="ts">
import { ref, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { LoadedPicture } from '@/common/utils/cropPicture';

defineProps<{
  open: boolean;
  /** Stays given while the dialog closes, which still shows it. */
  picture: LoadedPicture | null;
  /** Opens it above a fullscreen overlay; see BaseModal. */
  elevated?: boolean;
}>();

const emit = defineEmits<{ cancel: []; confirm: [image: Blob] }>();

const { t } = useI18n();

const cropper = useTemplateRef<{ crop: () => Promise<Blob> }>('cropper');
const errorText = ref('');

async function confirm() {
  if (!cropper.value) return;
  errorText.value = '';
  try {
    emit('confirm', await cropper.value.crop());
  } catch {
    errorText.value = t('common.errors.open_picture');
  }
}
</script>

<!-- Cuts a round picture, such as an avatar, out of one the user chose. -->
<template>
  <BaseModal
    :title="t('common.picture.crop.title')"
    :submit-text="t('common.actions.save')"
    :open="open"
    :submit="confirm"
    :error="errorText"
    :elevated="elevated"
    narrow
    @cancel="emit('cancel')"
  >
    <template #content>
      <BaseCropper v-if="picture" ref="cropper" :picture="picture" />
    </template>
  </BaseModal>
</template>
