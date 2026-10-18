<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RouteLocationRaw } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import {
  cleanupJobsQuery,
  emailQuotaQuery,
  serverMetricsQuery,
} from '@/modules/admin/utils/adminQueries';
import {
  isNearCapacity,
  serverLoadShare,
} from '@/modules/admin/utils/capacity';
import {
  daysUntilReset,
  emailQuotaShare,
} from '@/modules/admin/utils/emailQuota';
import { formatPercent } from '@/modules/admin/utils/metricFormat';
import AdminOverviewTile from './AdminOverviewTile.vue';

const I18N_BASE = 'admin.overview.status';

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

// Load failures stay silent here: the health page reports them.
const quotaQuery = useQuery(emailQuotaQuery());
const metricsQuery = useQuery(serverMetricsQuery('1h'));
const jobsQuery = useQuery(cleanupJobsQuery());

const percent = (share: number) => formatPercent(share * 100, locale.value);
const toneOf = (share: number | null): Tone =>
  share !== null && isNearCapacity(share) ? 'danger' : 'neutral';

const emailTile = computed<StatusTile>(() => {
  const quota = quotaQuery.data.value;
  const share = quota ? emailQuotaShare(quota) : null;
  return {
    key: 'emails',
    label: t('admin.overview.emails.quota.title'),
    to: { name: 'admin-health' },
    value: quota ? (share === null ? n(quota.used) : percent(share)) : null,
    tone: toneOf(share),
    hint: quota
      ? share === null
        ? t(`${I18N_BASE}.no_limit`)
        : t(`${I18N_BASE}.resets_in`, daysUntilReset(quota))
      : undefined,
    share,
  };
});

const serverTile = computed<StatusTile>(() => {
  const metrics = metricsQuery.data.value;
  const share = metrics ? serverLoadShare(metrics) : null;
  return {
    key: 'server',
    label: t('admin.overview.server.title'),
    to: { name: 'admin-health' },
    value: share === null ? null : percent(share),
    tone: toneOf(share),
    hint: t(`${I18N_BASE}.server_average`),
    share,
  };
});

const cleanupTile = computed<StatusTile>(() => {
  const jobs = jobsQuery.data.value;
  const overdue = jobs?.filter((job) => job.overdueCount > 0).length ?? 0;
  return {
    key: 'cleanup',
    label: t('admin.overview.cleanup_jobs.title'),
    to: { name: 'admin-health' },
    value: !jobs
      ? null
      : overdue
        ? t('admin.overview.cleanup_jobs.jobs_overdue', { count: overdue })
        : t('admin.overview.cleanup_jobs.all_ok'),
    tone: !jobs ? 'neutral' : overdue ? 'danger' : 'success',
  };
});

const tiles = computed(() => [
  emailTile.value,
  serverTile.value,
  cleanupTile.value,
]);
</script>

<template>
  <div class="grid md:grid-cols-3 gap-4">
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
