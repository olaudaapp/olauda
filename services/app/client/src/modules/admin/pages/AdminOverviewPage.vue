<script setup lang="ts">
import { computed } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import AdminAttentionList from '@/modules/admin/components/AdminAttentionList.vue';
import AdminDailyCharts from '@/modules/admin/components/AdminDailyCharts.vue';
import AdminFigure from '@/modules/admin/components/AdminFigure.vue';
import AdminFigures from '@/modules/admin/components/AdminFigures.vue';
import AdminLoad from '@/modules/admin/components/AdminLoad.vue';
import AdminRecentEvents from '@/modules/admin/components/AdminRecentEvents.vue';
import {
  adminStatsQuery,
  dailyActivityQuery,
  databasesQuery,
  emailQuotaQuery,
  securityAnomaliesQuery,
  serverMetricsQuery,
} from '@/modules/admin/utils/adminQueries';
import {
  cpuShare,
  diskShare,
  isNearCapacity,
  memoryShare,
} from '@/modules/admin/utils/capacity';
import {
  isQuotaRunningOut,
  quotaShare,
} from '@/modules/admin/utils/emailQuota';
import {
  formatByteSize,
  formatNumber,
  formatShare,
} from '@/modules/admin/utils/format';
import { peakOf } from '@/modules/admin/utils/series';

// What fails to load is in the list of what needs attention; its figure only
// stays empty.
const statsQuery = useQuery(adminStatsQuery());
const dailyQuery = useQuery(dailyActivityQuery());
const metricsQuery = useQuery(serverMetricsQuery('1h'));
const databasesOverview = useQuery(databasesQuery());
const quotaQuery = useQuery(emailQuotaQuery());
const securityQuery = useQuery(securityAnomaliesQuery('24h'));

const count = (value: number | undefined) =>
  value === undefined ? null : formatNumber(value);

const platformFigures = computed(() => {
  const stats = statsQuery.data.value;
  const days = dailyQuery.data.value;
  const today = days?.at(-1);
  const yesterday = days?.at(-2);
  const compared = (value: number | undefined) =>
    value === undefined ? undefined : `${formatNumber(value)} yesterday`;

  return [
    {
      label: 'Users',
      value: count(stats?.userCount),
      detail: stats && `+${formatNumber(stats.newUsersThisWeek)} in 7 days`,
      to: { name: 'admin-users' },
    },
    {
      label: 'Groups',
      value: count(stats?.groupCount),
      detail: stats && `+${formatNumber(stats.newGroupsThisWeek)} in 7 days`,
      to: { name: 'admin-groups' },
    },
    {
      label: 'Active Today',
      value: count(today?.activeUsers),
      detail: compared(yesterday?.activeUsers),
      to: { name: 'admin-analytics' },
    },
    {
      label: 'New Tasks Today',
      value: count(today?.newItems),
      detail: compared(yesterday?.newItems),
      to: { name: 'admin-analytics' },
    },
    {
      label: 'Failed Sign-Ins',
      value: count(securityQuery.data.value?.failedSignIns),
      detail: 'In 24 hours',
      to: { name: 'admin-security' },
    },
  ];
});

const systemFigures = computed(() => {
  const metrics = metricsQuery.data.value;
  const databases = databasesOverview.data.value;
  const quota = quotaQuery.data.value;
  const server = { name: 'admin-server' };

  const cpu = metrics ? cpuShare(metrics) : null;
  const cpuPeak = metrics?.load ? peakOf(metrics.load.cpu) : null;
  const memory = metrics ? memoryShare(metrics) : null;
  const disk = metrics ? diskShare(metrics) : null;
  const emails = quota ? quotaShare(quota) : null;
  const near = (share: number | null) =>
    share !== null && isNearCapacity(share);

  return [
    {
      label: 'CPU',
      value: cpu === null ? null : formatShare(cpu),
      detail:
        cpuPeak === null
          ? undefined
          : `${formatShare(cpuPeak / 100)} at most in 1 hour`,
      danger: near(cpu),
      to: server,
    },
    {
      label: 'Memory',
      value: memory === null ? null : formatShare(memory),
      detail: metrics?.memoryTotalBytes
        ? `Of ${formatByteSize(metrics.memoryTotalBytes)}`
        : undefined,
      danger: near(memory),
      to: server,
    },
    {
      label: 'Disk',
      value: disk === null ? null : formatShare(disk),
      detail: metrics?.disk
        ? `Of ${formatByteSize(metrics.disk.totalBytes)}`
        : undefined,
      danger: near(disk),
      to: server,
    },
    {
      label: 'Databases',
      value: databases
        ? formatByteSize(databases.app.sizeBytes + databases.auth.sizeBytes)
        : null,
      detail: databases && 'API and authorization',
      to: { name: 'admin-databases' },
    },
    {
      label: 'Emails This Month',
      value: count(quota?.used),
      detail: quota?.limit
        ? `Of ${formatNumber(quota.limit)}`
        : quota && 'No limit',
      danger: isQuotaRunningOut(emails),
      to: { name: 'admin-emails' },
    },
  ];
});
</script>

<template>
  <div class="flex flex-col gap-10">
    <AdminAttentionList />

    <!-- One grid on a phone, where two would each leave a gap at the end. -->
    <section
      class="grid grid-cols-2 gap-x-6 gap-y-5 sm:flex sm:flex-col sm:gap-7"
      aria-label="Figures"
    >
      <AdminFigures class="max-sm:contents">
        <AdminFigure
          v-for="figure in platformFigures"
          :key="figure.label"
          v-bind="figure"
        />
      </AdminFigures>
      <AdminFigures class="max-sm:contents">
        <AdminFigure
          v-for="figure in systemFigures"
          :key="figure.label"
          v-bind="figure"
        />
      </AdminFigures>
    </section>

    <BaseSection title="Last 28 Days">
      <template #action>
        <BaseLink class="text-sm" :to="{ name: 'admin-analytics' }"
          >Open Analytics</BaseLink
        >
      </template>
      <AdminLoad
        v-slot="{ data }"
        :query="dailyQuery"
        error="Couldn’t load the daily figures."
      >
        <div class="grid gap-4 lg:grid-cols-2">
          <AdminDailyCharts
            :days="data"
            :metrics="['activeUsers', 'appOpens']"
          />
        </div>
      </AdminLoad>
    </BaseSection>

    <AdminRecentEvents
      title="What Superadmins Did"
      :filter="{ category: 'admin' }"
      empty="Nothing in the last 90 days."
    />
  </div>
</template>
