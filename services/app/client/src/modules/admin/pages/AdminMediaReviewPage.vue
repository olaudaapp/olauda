<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import AdminMediaReviewCard from '@/modules/admin/components/AdminMediaReviewCard.vue';
import AdminReportCard from '@/modules/admin/components/AdminReportCard.vue';
import AdminReportGrid from '@/modules/admin/components/AdminReportGrid.vue';
import AdminReportStatusTabs from '@/modules/admin/components/AdminReportStatusTabs.vue';
import { useAdminReports } from '@/modules/admin/composables/useAdminReports';
import { useReportDecisions } from '@/modules/admin/composables/useReportDecisions';

const { status, setStatus, reports, loadingReports } =
  useAdminReports('automatic');
const { dismiss, deleteContent, banAuthor, isDeciding } = useReportDecisions();
const { t } = useI18n();

// A file being decided leaves the grid at once, without waiting for the
// server.
const queue = computed(() =>
  reports.value.filter((report) => !isDeciding(report)),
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
      <AdminReportGrid v-if="queue.length">
        <AdminMediaReviewCard
          v-for="report in queue"
          :key="report.id"
          :report="report"
          @keep="dismiss"
          @delete="(report) => deleteContent(report, true)"
        />
      </AdminReportGrid>
      <BaseEmptyState v-else>
        {{ t('admin.media_review.empty') }}
      </BaseEmptyState>
    </template>
    <BaseEmptyState v-else-if="!reports.length">
      {{ t(`admin.reports.empty.${status}`) }}
    </BaseEmptyState>
    <AdminReportGrid v-else>
      <AdminReportCard
        v-for="report in reports"
        :key="report.id"
        :report="report"
        :deciding="isDeciding(report)"
        @delete-content="deleteContent"
        @ban-author="banAuthor"
      />
    </AdminReportGrid>
  </div>
</template>
