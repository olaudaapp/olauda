<script setup lang="ts">
import { computed, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RouteLocationRaw } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { Ban, Mail, TimerOff, UserX } from '@lucide/vue';
import {
  accessControlsQuery,
  cleanupJobsQuery,
  emailQuotaQuery,
} from '@/modules/admin/utils/adminQueries';
import { isEmailQuotaRunningOut } from '@/modules/admin/utils/emailQuota';

const I18N_BASE = 'admin.overview.attention';

interface AttentionItem {
  key: string;
  label: string;
  icon: Component;
  to: RouteLocationRaw;
}

const { t, n } = useI18n();

// Load failures stay silent here: the system tab that owns each one reports them.
const accessControls = useQuery(accessControlsQuery());
const cleanupJobs = useQuery(cleanupJobsQuery());
const emailQuota = useQuery(emailQuotaQuery());

const items = computed<AttentionItem[]>(() => {
  const list: AttentionItem[] = [];

  const controls = accessControls.data.value;
  if (controls?.shutdown) {
    list.push({
      key: 'shutdown',
      label: t(`${I18N_BASE}.shutdown`),
      icon: Ban,
      to: { name: 'admin-controls' },
    });
  } else if (controls?.registrationPaused) {
    list.push({
      key: 'registration_paused',
      label: t(`${I18N_BASE}.registration_paused`),
      icon: UserX,
      to: { name: 'admin-controls' },
    });
  }

  const overdueJobs = (cleanupJobs.data.value ?? []).filter(
    (job) => job.overdueCount > 0,
  ).length;
  if (overdueJobs) {
    list.push({
      key: 'cleanup_jobs',
      label: t(`${I18N_BASE}.cleanup_jobs_overdue`, overdueJobs),
      icon: TimerOff,
      to: { name: 'admin-health' },
    });
  }

  const quota = emailQuota.data.value;
  if (quota?.limit && isEmailQuotaRunningOut(quota)) {
    list.push({
      key: 'email_quota',
      label: t(`${I18N_BASE}.email_quota`, {
        used: n(quota.used),
        limit: n(quota.limit),
      }),
      icon: Mail,
      to: { name: 'admin-health' },
    });
  }

  return list;
});
</script>

<template>
  <section v-if="items.length" class="flex flex-col -mx-4">
    <BaseList
      v-for="(item, i) in items"
      :key="item.key"
      :to="item.to"
      :separator="i < items.length - 1"
    >
      <template #icon>
        <component
          :is="item.icon"
          class="text-danger"
          :size="20"
          :stroke-width="1.8"
        />
      </template>
      <template #label>{{ item.label }}</template>
    </BaseList>
  </section>
</template>
