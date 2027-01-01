<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { AdminReport } from '@/modules/admin/types';
import { formatShare, plural } from '@/modules/admin/utils/format';
import AdminLink from './AdminLink.vue';
import AdminTime from './AdminTime.vue';

defineProps<{ report: AdminReport }>();

const { t } = useI18n();
</script>

<!-- Why one person, or automatic screening, reported something. -->
<template>
  <div class="flex flex-col gap-0.5">
    <p class="font-semibold text-on-ghost">
      <template v-if="report.automatic">
        <template v-if="report.screeningScore != null">
          Flagged by screening, {{ formatShare(report.screeningScore) }} risk
        </template>
        <template v-else>Couldn’t be screened</template>
      </template>
      <template v-else>{{
        report.category
          ? t(`tasks.report.category.options.${report.category}`)
          : 'Something else'
      }}</template>
    </p>
    <p v-if="report.reason" class="break-words text-on-ghost">
      “{{ report.reason }}”
    </p>
    <p class="type-secondary">
      <template v-if="!report.automatic">
        <AdminLink
          v-if="report.reportedBy && report.reporterEmail"
          :to="{ name: 'admin-user', params: { userId: report.reportedBy } }"
          >{{ report.reporterEmail }}</AdminLink
        >
        <template v-else>{{
          report.reporterEmail ?? 'Someone without an account'
        }}</template>,
      </template>
      <AdminTime :at="report.reportedAt" />
    </p>
    <p v-if="report.reporterDismissedCount" class="type-secondary">
      {{ plural(report.reporterDismissedCount, 'other report') }} from them
      dismissed in 90 days
    </p>
  </div>
</template>
