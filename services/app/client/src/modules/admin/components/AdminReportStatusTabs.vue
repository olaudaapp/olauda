<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { NavItem } from '@/common/components/BaseTabs.vue';
import { REPORT_STATUSES } from '@/modules/admin/composables/useAdminReports';
import type { ReportStatus } from '@/modules/admin/types';

defineProps<{
  status: ReportStatus;
}>();

const emit = defineEmits<{
  (e: 'change', status: ReportStatus): void;
}>();

const { t } = useI18n();

const isReportStatus = (id: string): id is ReportStatus =>
  REPORT_STATUSES.some((status) => status === id);

function onChange(id: string) {
  if (isReportStatus(id)) emit('change', id);
}

const items = computed<NavItem[]>(() =>
  REPORT_STATUSES.map((status) => ({
    id: status,
    label: t(`admin.reports.statuses.${status}`),
  })),
);
</script>

<template>
  <BaseTabs
    :items="items"
    :active-id="status"
    :label="t('admin.users.columns.status')"
    @change="onChange"
  />
</template>
