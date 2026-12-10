<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RouteLocationRaw } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import {
  adminStatsQuery,
  backgroundJobsQuery,
  emailQuotaQuery,
  serverMetricsQuery,
} from '@/modules/admin/utils/adminQueries';
import { countOverdueJobs } from '@/modules/admin/utils/backgroundJobs';
import {
  isNearCapacity,
  memoryShare,
  serverLoadShare,
} from '@/modules/admin/utils/capacity';
import {
  daysUntilReset,
  emailQuotaShare,
} from '@/modules/admin/utils/emailQuota';
import { formatPercent } from '@/modules/admin/utils/metricFormat';
import AdminOverviewTile from './AdminOverviewTile.vue';

type Tone = 'danger' | 'success' | 'neutral';

interface StatusTile {
  key: string;
  label: string;
  to: RouteLocationRaw;
  /** Null while it loads or when it could not be loaded. */
  value: string | null;
  tone: Tone;
  hint?: string;
  /** Fills a meter below the value, from 0 to 1. */
  share?: number | null;
}

const TONE_CLASSES: Record<Tone, string> = {
  danger: 'text-danger',
  success: 'text-success',
  neutral: '',
};

const { t, n, locale } = useI18n();

// Load failures stay silent here: the pages the tiles open report them.
const statsQuery = useQuery(adminStatsQuery());
const quotaQuery = useQuery(emailQuotaQuery());
const metricsQuery = useQuery(serverMetricsQuery('1h'));
const jobsQuery = useQuery(backgroundJobsQuery());

const percent = (share: number) => formatPercent(share * 100, locale.value);
const toneOf = (share: number | null): Tone =>
  share !== null && isNearCapacity(share) ? 'danger' : 'neutral';

const reportsTile = computed<StatusTile>(() => {
  const count = statsQuery.data.value?.reportCount;
  return {
    key: 'reports',
    label: t('admin.reports.title'),
    to: { name: 'admin-reports' },
    value: count === undefined ? null : n(count),
    tone: count === undefined ? 'neutral' : count ? 'danger' : 'success',
    hint: count ? t('admin.overview.status.reports_open') : undefined,
  };
});

const mediaReviewTile = computed<StatusTile>(() => {
  const count = statsQuery.data.value?.mediaReviewCount;
  return {
    key: 'media-review',
    label: t('admin.media_review.title'),
    to: { name: 'admin-media-review' },
    value: count === undefined ? null : n(count),
    tone: count === undefined ? 'neutral' : count ? 'danger' : 'success',
    hint: count ? t('admin.overview.status.reports_open') : undefined,
  };
});

const emailTile = computed<StatusTile>(() => {
  const quota = quotaQuery.data.value;
  const share = quota ? emailQuotaShare(quota) : null;
  return {
    key: 'emails',
    label: t('admin.email.quota.title'),
    to: { name: 'admin-email' },
    value: quota ? (share === null ? n(quota.used) : percent(share)) : null,
    tone: toneOf(share),
    hint: quota
      ? share === null
        ? t('admin.overview.status.no_limit')
        : t('admin.overview.status.resets_in', daysUntilReset(quota))
      : undefined,
    share,
  };
});

const serverTile = computed<StatusTile>(() => {
  const metrics = metricsQuery.data.value;
  const share = metrics ? serverLoadShare(metrics) : null;
  return {
    key: 'server',
    label: t('admin.server.load'),
    to: { name: 'admin-server' },
    value: share === null ? null : percent(share),
    tone: toneOf(share),
    hint: t('admin.overview.status.server_average'),
    share,
  };
});

const memoryTile = computed<StatusTile>(() => {
  const metrics = metricsQuery.data.value;
  const share = metrics ? memoryShare(metrics) : null;
  return {
    key: 'memory',
    label: t('admin.server.memory'),
    to: { name: 'admin-server' },
    value: share === null ? null : percent(share),
    tone: toneOf(share),
    hint: t('admin.overview.status.server_average'),
    share,
  };
});

const backgroundJobsTile = computed<StatusTile>(() => {
  const jobs = jobsQuery.data.value;
  const overdue = jobs ? countOverdueJobs(jobs) : 0;
  return {
    key: 'background-jobs',
    label: t('admin.jobs.title'),
    to: { name: 'admin-background-jobs' },
    value: !jobs
      ? null
      : overdue
        ? t('admin.jobs.jobs_overdue', { count: overdue })
        : t('admin.jobs.all_ok'),
    tone: !jobs ? 'neutral' : overdue ? 'danger' : 'success',
  };
});

const tiles = computed(() => [
  reportsTile.value,
  mediaReviewTile.value,
  emailTile.value,
  serverTile.value,
  backgroundJobsTile.value,
  memoryTile.value,
]);
</script>

<template>
  <div class="grid md:grid-cols-2 xl:grid-cols-4 gap-4">
    <AdminOverviewTile
      v-for="tile in tiles"
      :key="tile.key"
      :label="tile.label"
      :to="tile.to"
    >
      <span
        class="text-3xl font-bold leading-none tabular-nums"
        :class="
          tile.value === null ? 'text-on-ghost-muted' : TONE_CLASSES[tile.tone]
        "
        >{{ tile.value ?? '–' }}</span
      >
      <span
        v-if="tile.share != null"
        class="h-1.5 rounded-full bg-ghost-border overflow-hidden"
        aria-hidden="true"
      >
        <span
          class="block h-full rounded-full"
          :class="tile.tone === 'danger' ? 'bg-danger' : 'bg-accent'"
          :style="{ width: `${tile.share * 100}%` }"
        />
      </span>
      <span v-if="tile.hint" class="text-sm text-on-ghost-muted">{{
        tile.hint
      }}</span>
    </AdminOverviewTile>
  </div>
</template>
