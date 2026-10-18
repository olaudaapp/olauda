<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { Plus } from '@lucide/vue';
import { useToast } from '@/common/composables/useToast';
import AdminOverviewActivity from '@/modules/admin/components/AdminOverviewActivity.vue';
import AdminOverviewBanner from '@/modules/admin/components/AdminOverviewBanner.vue';
import AdminOverviewCounts from '@/modules/admin/components/AdminOverviewCounts.vue';
import AdminOverviewStatus from '@/modules/admin/components/AdminOverviewStatus.vue';
import AdminReportCard from '@/modules/admin/components/AdminReportCard.vue';
import AdminSystemAnnouncementFormModal from '@/modules/admin/components/AdminSystemAnnouncementFormModal.vue';
import { useAdminReports } from '@/modules/admin/composables/useAdminReports';

const { reports, loadingReports, deleteReport } = useAdminReports();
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
  toast.success(t('admin.announcements.success.save'));
}
</script>

<template>
  <BasePageHeader>
    {{ t('admin.overview.title') }}
    <template #action>
      <BaseTooltip
        :content="t('admin.announcements.create_button')"
        placement="bottom"
      >
        <BaseButton
          variant="action"
          :icon="Plus"
          icon-classes="size-6"
          :aria-label="t('admin.announcements.create_button')"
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

    <section class="flex flex-col gap-3">
      <BaseRow>
        <h3>{{ t('admin.reports.title') }}</h3>
        <span
          v-if="reports.length"
          class="text-on-danger bg-danger rounded-full text-sm font-semibold px-2.5 py-0.5"
          >{{ reports.length }}</span
        >
      </BaseRow>

      <div v-if="loadingReports" class="flex justify-center p-10">
        <BaseSpinner on="ghost" size="24px" />
      </div>
      <div v-else-if="!reports.length" class="text-on-ghost-muted py-2">
        {{ t('admin.reports.empty') }}
      </div>
      <div
        v-else
        class="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-x-8 gap-y-16"
      >
        <AdminReportCard
          v-for="r in reports"
          :key="r.id"
          :report="r"
          @delete="deleteReport"
        />
      </div>
    </section>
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
