<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import AdminOverviewAttention from '@/modules/admin/components/AdminOverviewAttention.vue';
import AdminReportCard from '@/modules/admin/components/AdminReportCard.vue';
import { useAdminReports } from '@/modules/admin/composables/useAdminReports';

const { reports, loadingReports, deleteReport } = useAdminReports();
const { t } = useI18n();
</script>

<template>
  <BasePageHeader>{{ t('admin.overview.title') }}</BasePageHeader>

  <div class="flex flex-col gap-7">
    <AdminOverviewAttention />

    <section class="flex flex-col gap-3">
      <BaseRow>
        <h3>{{ t('admin.reports.title') }}</h3>
        <span
          v-if="reports.length"
          class="text-on-ghost-muted bg-ghost-hover rounded-full text-sm font-semibold px-2.5 py-0.5"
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
</template>
