<script setup lang="ts">
import { computed, ref } from 'vue';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import AdminFilterButton from '@/modules/admin/components/AdminFilterButton.vue';
import AdminFilterSheet from '@/modules/admin/components/AdminFilterSheet.vue';
import AdminLoad from '@/modules/admin/components/AdminLoad.vue';
import AdminPageControls from '@/modules/admin/components/AdminPageControls.vue';
import AdminReportCase from '@/modules/admin/components/AdminReportCase.vue';
import {
  REPORT_STATUSES,
  useAdminReports,
} from '@/modules/admin/composables/useAdminReports';
import { useReportDecisions } from '@/modules/admin/composables/useReportDecisions';
import type { ReportSource, ReportStatus } from '@/modules/admin/types';
import { formatNumber } from '@/modules/admin/utils/format';
import { reportCases } from '@/modules/admin/utils/reportCases';

const { params, setParams, query } = useAdminReports();
const { dismiss, deleteContent, banAuthor, isDeciding, isSettling } =
  useReportDecisions();
const isMobile = useIsMobileViewport();
const sheetOpen = ref(false);

const STATUS_LABELS: Record<ReportStatus, string> = {
  open: 'Open',
  upheld: 'Upheld',
  dismissed: 'Dismissed',
};
const EMPTY_TEXTS: Record<ReportStatus, string> = {
  open: 'Nothing to Decide',
  upheld: 'No Upheld Reports',
  dismissed: 'No Dismissed Reports',
};
const tabs = REPORT_STATUSES.map((id) => ({ id, label: STATUS_LABELS[id] }));
const SOURCE_OPTIONS = [
  { value: '', label: 'All reports' },
  { value: 'member', label: 'From people' },
  { value: 'automatic', label: 'From screening' },
];

const setSource = (source: string) =>
  setParams({ source: source as '' | ReportSource });

// A case being decided leaves the list at once, without waiting for the server.
const cases = computed(() =>
  reportCases(query.data.value?.items ?? []).filter(
    (reportCase) => !isDeciding(reportCase),
  ),
);
</script>

<template>
  <!-- One root, as the page is kept alive behind what it leads to. -->
  <div>
    <AdminPageControls>
      <BaseTabs
        class="max-md:min-w-0 max-md:flex-1"
        label="Status"
        :items="tabs"
        :active-id="params.status"
        @change="(id) => setParams({ status: id as ReportStatus })"
      />
      <AdminFilterButton
        v-if="isMobile"
        :active="!!params.source"
        @click="sheetOpen = true"
      />
      <BaseSelect
        v-else
        class="w-44"
        :model-value="params.source"
        :options="SOURCE_OPTIONS"
        title="Source"
        @update:model-value="setSource"
      />
    </AdminPageControls>
    <AdminFilterSheet
      :open="isMobile && sheetOpen"
      :filters="[
        {
          key: 'source',
          label: 'Source',
          value: params.source,
          options: SOURCE_OPTIONS,
        },
      ]"
      @change="(_, source) => setSource(source)"
      @close="sheetOpen = false"
    />

    <AdminLoad
      v-slot="{ data }"
      :query="query"
      error="Couldn’t load the reports."
    >
      <BaseEmptyState v-if="!cases.length">
        {{ EMPTY_TEXTS[params.status] }}
      </BaseEmptyState>
      <div
        v-else
        class="flex flex-col"
        :class="{ 'pointer-events-none': isSettling }"
      >
        <AdminReportCase
          v-for="reportCase in cases"
          :key="reportCase.key"
          :report-case="reportCase"
          class="border-t border-ghost-border py-7 first:border-t-0 first:pt-0"
          @dismiss="dismiss(reportCase)"
          @delete-content="deleteContent(reportCase)"
          @ban-author="banAuthor(reportCase)"
        />
        <p v-if="data.total > data.items.length" class="type-secondary">
          Shows the first {{ formatNumber(data.items.length) }} of
          {{ formatNumber(data.total) }} reports.
        </p>
      </div>
    </AdminLoad>
  </div>
</template>
