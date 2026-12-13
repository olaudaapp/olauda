<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { Plus } from '@lucide/vue';
import { PLUS_ICON_CLASSES } from '@/shell/composables/usePageActions';
import { useToast } from '@/common/composables/useToast';
import AdminOverviewActivity from '@/modules/admin/components/AdminOverviewActivity.vue';
import AdminOverviewBanner from '@/modules/admin/components/AdminOverviewBanner.vue';
import AdminOverviewCounts from '@/modules/admin/components/AdminOverviewCounts.vue';
import AdminOverviewStatus from '@/modules/admin/components/AdminOverviewStatus.vue';
import AdminSystemAnnouncementFormModal from '@/modules/admin/components/AdminSystemAnnouncementFormModal.vue';

const { t } = useI18n();
const toast = useToast();

const announcementFormOpen = ref(false);
/** Remounts the form, so each opening starts from a fresh draft. */
const announcementFormKey = ref(0);

function openAnnouncementForm() {
  announcementFormKey.value += 1;
  announcementFormOpen.value = true;
}

// The list it lands in is on another page, so the toast confirms it.
function onAnnouncementSaved() {
  announcementFormOpen.value = false;
  toast(t('admin.announcements.success.save'));
}
</script>

<template>
  <BasePageHeader>
    {{ t('admin.overview.title') }}
    <template #action>
      <BaseTooltip
        :content="t('admin.announcements.actions.create')"
        placement="bottom"
      >
        <BaseButton
          variant="action"
          :icon="Plus"
          :icon-classes="PLUS_ICON_CLASSES.md"
          :aria-label="t('admin.announcements.actions.create')"
          @click="openAnnouncementForm"
        />
      </BaseTooltip>
    </template>
  </BasePageHeader>

  <div class="flex flex-col gap-8">
    <AdminOverviewBanner />

    <div class="flex flex-col gap-4">
      <AdminOverviewCounts />

      <AdminOverviewActivity />

      <AdminOverviewStatus />
    </div>
  </div>

  <AdminSystemAnnouncementFormModal
    v-if="announcementFormKey"
    :key="announcementFormKey"
    :open="announcementFormOpen"
    :announcement="null"
    @cancel="announcementFormOpen = false"
    @saved="onAnnouncementSaved"
  />
</template>
