<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import AdminReportCard from '@/modules/admin/components/AdminReportCard.vue';
import AdminReportGrid from '@/modules/admin/components/AdminReportGrid.vue';
import AdminReportStatusTabs from '@/modules/admin/components/AdminReportStatusTabs.vue';
import { useAdminReports } from '@/modules/admin/composables/useAdminReports';
import { useReportDecisions } from '@/modules/admin/composables/useReportDecisions';

const { status, setStatus, reports, loadingReports } =
  useAdminReports('member');
const { dismiss, deleteContent, banAuthor, isDeciding } = useReportDecisions();
const { t } = useI18n();
</script>

<template>
  <BasePageHeader>{{ t('admin.reports.title') }}</BasePageHeader>

  <div class="flex flex-col gap-6">
    <AdminReportStatusTabs :status="status" @change="setStatus" />

    <div v-if="loadingReports" class="flex justify-center p-10">
      <BaseSpinner on="ghost" size="24px" />
    </div>
    <BaseEmptyState v-else-if="!reports.length">
      {{ t(`admin.reports.empty.${status}`) }}
    </BaseEmptyState>
    <AdminReportGrid v-else>
      <AdminReportCard
        v-for="report in reports"
        :key="report.id"
        :report="report"
        :deciding="isDeciding(report)"
        @dismiss="dismiss"
        @delete-content="deleteContent"
        @ban-author="banAuthor"
      />
    </AdminReportGrid>
  </div>
</template>
