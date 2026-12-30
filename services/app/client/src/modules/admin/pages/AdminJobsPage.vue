<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query';
import AdminAllClear from '@/modules/admin/components/AdminAllClear.vue';
import AdminLoad from '@/modules/admin/components/AdminLoad.vue';
import AdminRows from '@/modules/admin/components/AdminRows.vue';
import type { BackgroundJob } from '@/modules/admin/types';
import { backgroundJobsQuery } from '@/modules/admin/utils/adminQueries';
import { describedJobs } from '@/modules/admin/utils/backgroundJobs';
import { formatNumber } from '@/modules/admin/utils/format';

const query = useQuery(backgroundJobsQuery());

const COLUMNS = [
  { label: 'Job' },
  { label: 'Left to Do' },
  { label: 'What It Does' },
  { label: 'Scheduled As' },
];

const keepUp = (jobs: readonly BackgroundJob[]) =>
  jobs.every(({ overdueCount }) => overdueCount === 0);
</script>

<template>
  <AdminLoad
    v-slot="{ data }"
    :query="query"
    error="Couldn’t load the background jobs."
  >
    <div class="flex flex-col gap-4">
      <AdminAllClear v-if="keepUp(data)">Every job keeps up</AdminAllClear>
      <AdminRows
        :items="describedJobs(data)"
        :item-key="({ job }) => job"
        :columns="COLUMNS"
      >
        <template #name="{ item }">
          <span class="md:font-medium">{{ item.label }}</span>
        </template>
        <template #cells="{ item }">
          <td
            :class="
              item.overdueCount
                ? 'font-semibold text-danger'
                : 'text-on-ghost-muted'
            "
          >
            {{
              item.overdueCount ? formatNumber(item.overdueCount) : 'Nothing'
            }}
          </td>
          <td class="w-full min-w-72! whitespace-normal! text-on-ghost-muted">
            {{ item.rule }}
          </td>
          <td class="font-mono text-xs! text-on-ghost-muted">{{ item.job }}</td>
        </template>
        <template #summary="{ item }">{{ item.rule }}</template>
        <template #end="{ item }">
          <span
            v-if="item.overdueCount"
            class="font-semibold text-danger tabular-nums"
            >{{ formatNumber(item.overdueCount) }} left</span
          >
        </template>
      </AdminRows>
    </div>
  </AdminLoad>
</template>
