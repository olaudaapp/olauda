<script setup lang="ts">
import { DeleteIcon, PlusIcon } from '@/common/icons';
import { PLUS_ICON_CLASSES } from '@/shell/composables/usePageActions';
import { useAnnouncementFormModal } from '@/modules/announcements/stores/useAnnouncementFormModal';
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroupAnnouncementsAdmin } from '@/modules/groups/composables/useGroupAnnouncementsAdmin';
import AnnouncementList from '@/modules/announcements/components/AnnouncementList.vue';
import { fromGroupAnnouncement } from '@/modules/announcements/composables/useAnnouncementFeed';

const groupId = useGroupPageId();
const { announcements, loading, loadFailed, reload, deleteAnnouncement } =
  useGroupAnnouncementsAdmin();
const listedAnnouncements = computed(() =>
  announcements.value.map(fromGroupAnnouncement),
);

const { t } = useI18n();

const announcementFormModal = useAnnouncementFormModal();

const { checkPermission } = useGroups();
const canManageAnnouncements = computed(() =>
  checkPermission('manage_announcements'),
);
</script>

<template>
  <div class="flex flex-1 flex-col">
    <BasePageHeader>
      <template #action>
        <BaseIconButton
          v-if="canManageAnnouncements"
          :label="t('announcements.actions.create')"
          variant="action"
          :icon="PlusIcon"
          :icon-classes="PLUS_ICON_CLASSES.md"
          @click="announcementFormModal.openFor(groupId, { local: true })"
        />
      </template>
    </BasePageHeader>

    <AnnouncementList
      class="flex-1"
      :announcements="listedAnnouncements"
      :loading="loading"
      :load-failed="loadFailed"
      @retry="reload"
    >
      <template #actions="{ announcement }">
        <BaseIconButton
          v-if="canManageAnnouncements"
          :label="t('common.actions.delete')"
          size="sm"
          :icon="DeleteIcon"
          @click="deleteAnnouncement(announcement.id)"
        />
      </template>
    </AnnouncementList>
  </div>
</template>
