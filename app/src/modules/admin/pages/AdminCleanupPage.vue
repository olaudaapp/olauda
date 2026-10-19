<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useCleanupJobs } from '@/modules/admin/composables/useCleanupJobs';
import { countOverdueJobs } from '@/modules/admin/utils/cleanupJobs';

const I18N_BASE = 'admin.overview.cleanup_jobs';

const i18n = useI18n();
const { t } = i18n;
const { jobs, loading, failed, loadJobs } = useCleanupJobs();

function optionalText(key: string): string | undefined {
  return i18n.te(key) ? t(key) : undefined;
}

// A job this build has no text for still shows, under its scheduled name.
const rows = computed(() =>
  jobs.value.map(({ job, overdueCount }) => ({
    job,
    overdueCount,
    label: optionalText(`${I18N_BASE}.jobs.${job}.label`) ?? job,
    rule: optionalText(`${I18N_BASE}.jobs.${job}.rule`),
  })),
);

const overdueJobCount = computed(() => countOverdueJobs(jobs.value));
</script>

<template>
  <BasePageHeader>
    {{ t(`${I18N_BASE}.title`) }}
    <template v-if="!loading && !failed && rows.length" #info>
      <span
        class="text-sm font-semibold"
        :class="overdueJobCount ? 'text-danger' : 'text-success'"
      >
        {{
          overdueJobCount
            ? t(`${I18N_BASE}.jobs_overdue`, { count: overdueJobCount })
            : t(`${I18N_BASE}.all_ok`)
        }}
      </span>
    </template>
  </BasePageHeader>

  <div>
    <div v-if="loading" class="flex justify-center p-4">
      <BaseSpinner on="ghost" size="20px" />
    </div>
    <div v-else-if="failed" class="flex justify-center p-4">
      <BaseButton variant="ghost" @click="loadJobs">
        {{ t(`${I18N_BASE}.retry`) }}
      </BaseButton>
    </div>
    <template v-else>
      <!-- A grid rather than CSS columns keeps both halves' rows aligned
             when a rule wraps onto a second line. -->
      <ul class="grid md:grid-cols-2 md:gap-x-8">
        <li
          v-for="row in rows"
          :key="row.job"
          class="flex items-baseline justify-between gap-3 py-2 text-sm border-b border-ghost-border last:border-b-0 md:[&:nth-last-child(-n+2)]:border-b-0"
        >
          <span class="flex flex-wrap gap-x-1 min-w-0">
            <span class="font-semibold">{{ row.label }}</span>
            <span v-if="row.rule" class="text-on-ghost-muted">
              {{ row.rule }}</span
            >
          </span>
          <span
            class="shrink-0 font-semibold tabular-nums"
            :class="row.overdueCount > 0 ? 'text-danger' : 'text-success'"
          >
            {{
              row.overdueCount > 0
                ? t(`${I18N_BASE}.overdue`, { count: row.overdueCount })
                : t(`${I18N_BASE}.ok`)
            }}
          </span>
        </li>
      </ul>
    </template>
  </div>
</template>
