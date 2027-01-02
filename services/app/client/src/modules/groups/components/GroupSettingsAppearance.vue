<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation } from '@tanstack/vue-query';
import { uploadGroupAvatar } from '@/api/files';
import { useGroupGeneralSettings } from '@/modules/groups/composables/useGroupGeneralSettings';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { GROUP_NAME_MAX_LENGTH } from '@/modules/groups/types';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';

const confirmModal = useConfirmModal();
const { t } = useI18n();
const groupId = useGroupPageId();
const { activeGroupAvatarUrl, checkPermission } = useGroups();
const canEditProfile = computed(() => checkPermission('edit_group_profile'));

const { groupName, saveGroupName, saveGroupAvatar } = useGroupGeneralSettings();

const avatarUpload = useMutation({
  mutationFn: (image: Blob) => uploadGroupAvatar(image, groupId),
});

async function savePicture(image: Blob) {
  const { id } = await avatarUpload.mutateAsync(image);
  await saveGroupAvatar(id);
}

async function deletePicture() {
  const isConfirmed = await confirmModal.ask({
    title: t('groups.picture.confirm_delete.title'),
    content: t('groups.picture.confirm_delete.description'),
    submitText: t('common.actions.delete'),
    danger: true,
  });
  if (isConfirmed) await saveGroupAvatar(null);
}
</script>

<template>
  <BaseProfileHeader
    :name="groupName"
    :editable="canEditProfile"
    :name-label="t('groups.fields.name.label')"
    :name-placeholder="t('groups.fields.name.placeholder')"
    :name-max-length="GROUP_NAME_MAX_LENGTH"
    :save-name="saveGroupName"
  >
    <template #picture>
      <BaseAvatarEditor
        v-if="canEditProfile"
        :name="groupName"
        :picture="activeGroupAvatarUrl"
        :label="t('groups.actions.change_picture')"
        :save="savePicture"
        :remove="deletePicture"
      />
      <BaseAvatarViewer
        v-else
        :name="groupName"
        :picture="activeGroupAvatarUrl"
        :size="24"
        :label="t('groups.fields.picture.label')"
      />
    </template>
  </BaseProfileHeader>
</template>
