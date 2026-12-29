<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { formatDate } from '@/common/utils/formatDate';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { groupMemberRoute } from '@/modules/groups/utils/routes';
import { useFileViewerModal } from '@/modules/tasks/stores/useFileViewerModal';
import type { Attachment } from '@/modules/tasks/types';

defineProps<{
  open: boolean;
  file: Attachment | null;
  isSuperAdmin?: boolean;
}>();

const emit = defineEmits<{ cancel: [] }>();

const { t } = useI18n();
const groupId = useGroupPageId();
const fileViewerModal = useFileViewerModal();

function openMember() {
  fileViewerModal.close();
  emit('cancel');
}
</script>

<template>
  <!-- Elevated so it opens above the fullscreen file viewer when triggered
       from the viewer's menu. -->
  <BaseModal
    :title="t('tasks.files.info.title')"
    :open="open"
    sheet
    elevated
    @cancel="emit('cancel')"
  >
    <template #content>
      <dl class="flex flex-col gap-4">
        <BaseFact :label="t('tasks.files.info.uploaded')">{{
          file?.createdAt ? formatDate(file.createdAt) : t('common.unknown')
        }}</BaseFact>

        <BaseFact :label="t('tasks.files.info.uploaded_by')"
          ><BaseLink
            v-if="file?.createdBy && file.createdByName"
            :to="groupMemberRoute(groupId, file.createdBy)"
            @click="openMember"
            >{{ file.createdByName }}</BaseLink
          >
          <template v-else>{{
            file?.createdByName || t('common.unknown')
          }}</template>
          <span
            v-if="isSuperAdmin && file?.createdByEmail"
            class="type-secondary ml-0.5"
          >
            ({{ file?.createdByEmail }})
          </span></BaseFact
        >
      </dl>
    </template>
  </BaseModal>
</template>
