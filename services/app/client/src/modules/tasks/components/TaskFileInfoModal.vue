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
  <BaseModal :open="open" sheet elevated @cancel="emit('cancel')">
    <template #title>
      {{ t('tasks.files.info.title') }}
    </template>

    <template #content>
      <dl class="flex flex-col gap-4">
        <div>
          <dt class="text-sm text-on-ghost-muted font-normal">
            {{ t('tasks.files.info.uploaded') }}
          </dt>
          <dd class="text-base text-on-ghost font-medium">
            {{
              file?.createdAt ? formatDate(file.createdAt) : t('common.unknown')
            }}
          </dd>
        </div>

        <div>
          <dt class="text-sm text-on-ghost-muted font-normal">
            {{ t('tasks.files.info.uploaded_by') }}
          </dt>
          <dd class="text-base text-on-ghost font-medium">
            <BaseLink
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
              class="text-on-ghost-muted text-sm ml-0.5"
            >
              ({{ file?.createdByEmail }})
            </span>
          </dd>
        </div>
      </dl>
    </template>
  </BaseModal>
</template>
