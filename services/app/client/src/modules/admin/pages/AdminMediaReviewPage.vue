<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import AdminMediaReviewItem from '@/modules/admin/components/AdminMediaReviewItem.vue';
import AdminReportCard from '@/modules/admin/components/AdminReportCard.vue';
import AdminReportStatusTabs from '@/modules/admin/components/AdminReportStatusTabs.vue';
import { useAdminReports } from '@/modules/admin/composables/useAdminReports';
import { useReportDecisions } from '@/modules/admin/composables/useReportDecisions';

const { status, setStatus, reports, total, loadingReports } =
  useAdminReports('automatic');
const { dismiss, deleteContent, banAuthor, isDeciding } = useReportDecisions();
const { t } = useI18n();

// A file being decided leaves the queue at once, so the next one shows
// without waiting for the server.
const queue = computed(() =>
  reports.value.filter((report) => !isDeciding(report)),
);
const current = computed(() => queue.value[0]);
const remaining = computed(
  () => total.value - (reports.value.length - queue.value.length),
);
</script>

<template>
  <BasePageHeader>{{ t('admin.media_review.title') }}</BasePageHeader>

  <div class="flex flex-col gap-6">
    <AdminReportStatusTabs :status="status" @change="setStatus" />

    <div v-if="loadingReports" class="flex justify-center p-10">
      <BaseSpinner on="ghost" size="24px" />
    </div>
    <template v-else-if="status === 'open'">
      <AdminMediaReviewItem
        v-if="current"
        :key="current.id"
        :report="current"
        :remaining="remaining"
        @keep="dismiss"
        @delete="(report) => deleteContent(report, true)"
        @ban-author="banAuthor"
      />
      <BaseEmptyState v-else>
        {{ t('admin.media_review.empty') }}
      </BaseEmptyState>
    </template>
    <BaseEmptyState v-else-if="!reports.length">
      {{ t(`admin.reports.empty.${status}`) }}
    </BaseEmptyState>
    <div
      v-else
      class="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-x-8 gap-y-16"
    >
      <AdminReportCard
        v-for="report in reports"
        :key="report.id"
        :report="report"
        :deciding="isDeciding(report)"
        @delete-content="deleteContent"
        @ban-author="banAuthor"
      />
    </div>
  </div>
</template>
