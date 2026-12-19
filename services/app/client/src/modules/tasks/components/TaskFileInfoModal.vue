<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { formatDate } from '@/common/utils/formatDate';
import { useNativePresentation } from '@/common/composables/useNativePresentation';
import { showNativeDetails } from '@/common/utils/nativeSheet';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { groupMemberRoute } from '@/modules/groups/utils/routes';
import { useFileViewerModal } from '@/modules/tasks/stores/useFileViewerModal';
import type { Attachment } from '@/modules/tasks/types';

const props = defineProps<{
  open: boolean;
  file: Attachment | null;
  isSuperAdmin?: boolean;
}>();

const emit = defineEmits<{ cancel: [] }>();

const { t } = useI18n();
const groupId = useGroupPageId();
const fileViewerModal = useFileViewerModal();
const router = useRouter();

function openMember() {
  fileViewerModal.close();
  emit('cancel');
}

// The iOS app shows the facts as the system's sheet of grouped rows, above
// the file viewer.
const { webOpen } = useNativePresentation(
  () => props.open,
  async () => {
    const file = props.file;
    const memberId = await showNativeDetails({
      title: t('tasks.files.info.title'),
      fields: [
        {
          label: t('tasks.files.info.uploaded'),
          values: [
            {
              text: file?.createdAt
                ? formatDate(file.createdAt)
                : t('common.unknown'),
            },
          ],
        },
        {
          label: t('tasks.files.info.uploaded_by'),
          values: [
            {
              text: file?.createdByName || t('common.unknown'),
              note: (props.isSuperAdmin && file?.createdByEmail) || undefined,
              action:
                file?.createdBy && file.createdByName
                  ? file.createdBy
                  : undefined,
            },
          ],
        },
      ],
    });
    if (memberId) {
      void router.push(groupMemberRoute(groupId, memberId));
      openMember();
    } else {
      emit('cancel');
    }
  },
);
</script>

<template>
  <!-- Elevated so it opens above the fullscreen file viewer when triggered
       from the viewer's menu. -->
  <BaseModal :open="webOpen" sheet elevated @cancel="emit('cancel')">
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
