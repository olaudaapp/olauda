<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import AdminReportCard from '@/modules/admin/components/AdminReportCard.vue';
import { useAdminReports } from '@/modules/admin/composables/useAdminReports';

const { reports, loadingReports, deleteReport } = useAdminReports();
const { t } = useI18n();
</script>

<template>
  <BasePageHeader>{{ t('admin.reports.title') }}</BasePageHeader>

  <div v-if="loadingReports" class="flex justify-center p-10">
    <BaseSpinner on="ghost" size="24px" />
  </div>
  <BaseEmptyState v-else-if="!reports.length">
    {{ t('admin.reports.empty') }}
  </BaseEmptyState>
  <div
    v-else
    class="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-x-8 gap-y-16"
  >
    <AdminReportCard
      v-for="report in reports"
      :key="report.id"
      :report="report"
      @delete="deleteReport"
    />
  </div>
</template>
