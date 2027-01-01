<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query';
import { useMinuteClock } from '@/common/composables/useMinuteClock';
import AdminFigure from '@/modules/admin/components/AdminFigure.vue';
import AdminFigures from '@/modules/admin/components/AdminFigures.vue';
import AdminLoad from '@/modules/admin/components/AdminLoad.vue';
import AdminTimeSeriesChart from '@/modules/admin/components/AdminTimeSeriesChart.vue';
import { useAdminAttention } from '@/modules/admin/composables/useAdminAttention';
import type { Concern, EmailActivity, EmailQuota } from '@/modules/admin/types';
import {
  emailActivityQuery,
  emailQuotaQuery,
} from '@/modules/admin/utils/adminQueries';
import { emailSeries } from '@/modules/admin/utils/emailActivity';
import { resendErrorText } from '@/modules/admin/utils/emailErrors';
import { quotaShare } from '@/modules/admin/utils/emailQuota';
import {
  capitalize,
  formatAgo,
  formatDate,
  formatNumber,
  formatShare,
} from '@/modules/admin/utils/format';

const quota = useQuery(emailQuotaQuery());
const activity = useQuery(emailActivityQuery());
const now = useMinuteClock();
const { needsLook } = useAdminAttention();

function quotaFigures({ used, limit, resetsAt, daily }: EmailQuota) {
  const usage = (
    label: string,
    concern: Concern,
    part: { used: number; limit?: number | null },
  ) => {
    const share = quotaShare(part);
    return {
      label,
      value: formatNumber(part.used),
      detail:
        part.limit && share !== null
          ? `${formatShare(share)} of ${formatNumber(part.limit)}`
          : 'No limit',
      danger: needsLook(concern),
    };
  };
  return [
    usage('This Month', 'emailsMonth', { used, limit }),
    ...(daily ? [usage('Today', 'emailsDay', daily)] : []),
    {
      label: 'Month Starts Over',
      value: formatDate(resetsAt),
      detail: capitalize(formatAgo(resetsAt, now.value)),
    },
  ];
}

function deliveryFigure({ days }: EmailActivity) {
  const sent = days.reduce((sum, day) => sum + day.sent, 0);
  const undelivered = days.reduce((sum, day) => sum + day.undelivered, 0);
  return {
    label: 'Not Delivered',
    value: sent ? formatShare(undelivered / sent) : '0%',
    detail: `${formatNumber(undelivered)} in 28 days`,
  };
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <AdminLoad v-slot="{ data }" :query="quota" :error="resendErrorText">
      <AdminFigures>
        <AdminFigure
          v-for="figure in quotaFigures(data)"
          :key="figure.label"
          v-bind="figure"
        />
        <AdminFigure
          v-if="activity.data.value"
          v-bind="deliveryFigure(activity.data.value)"
        />
      </AdminFigures>
    </AdminLoad>

    <!-- Both ask Resend, so one message is enough when it cannot be reached. -->
    <AdminLoad
      v-if="!(quota.isLoadingError.value && activity.isLoadingError.value)"
      v-slot="{ data }"
      :query="activity"
      :error="resendErrorText"
    >
      <AdminTimeSeriesChart
        title="Emails per Day"
        v-bind="emailSeries(data.days)"
        :format="formatNumber"
        daily
        whole
        summary="total"
      />
    </AdminLoad>
  </div>
</template>
