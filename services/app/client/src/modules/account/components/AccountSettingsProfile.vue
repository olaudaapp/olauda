<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { useI18n } from 'vue-i18n';
import {
  USER_NAME_MAX_LENGTH,
  useProfile,
} from '@/modules/account/composables/useProfile';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';

const { t } = useI18n();
const confirmModal = useConfirmModal();
const { user } = storeToRefs(useUserStore());
const { saveName, savePicture, deletePicture } = useProfile();

async function confirmDeletePicture() {
  const isConfirmed = await confirmModal.ask({
    title: t('account.profile.confirm_delete_picture.title'),
    content: t('account.profile.confirm_delete_picture.description'),
    submitText: t('common.actions.delete'),
    danger: true,
  });
  if (isConfirmed) await deletePicture();
}
</script>

<template>
  <BaseProfileHeader
    v-if="user"
    :name="user.username"
    :picture="user.avatarUrl"
    :person-id="user.id"
    :name-label="t('account.profile.name.label')"
    :name-placeholder="t('account.profile.name.placeholder')"
    :name-max-length="USER_NAME_MAX_LENGTH"
    :picture-label="t('common.profile_picture')"
    :change-picture-label="t('account.actions.change_picture')"
    :save-name="saveName"
    :save-picture="savePicture"
    :remove-picture="confirmDeletePicture"
  >
    <p class="truncate">{{ user.email }}</p>
  </BaseProfileHeader>
</template>
