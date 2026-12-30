<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query';
import AdminDailyBarChart from '@/modules/admin/components/AdminDailyBarChart.vue';
import AdminDailyCharts from '@/modules/admin/components/AdminDailyCharts.vue';
import AdminLoad from '@/modules/admin/components/AdminLoad.vue';
import AdminShareBars from '@/modules/admin/components/AdminShareBars.vue';
import AdminWeeklyRhythmHeatmap from '@/modules/admin/components/AdminWeeklyRhythmHeatmap.vue';
import type { DailyActivity } from '@/modules/admin/types';
import {
  accountActivityQuery,
  accountSecurityQuery,
  clientStatsQuery,
  dailyActivityQuery,
  weeklyRhythmQuery,
} from '@/modules/admin/utils/adminQueries';
import {
  BROWSER_LABELS,
  DEVICE_LABELS,
  PLATFORM_LABELS,
  rankedBrowsers,
} from '@/modules/admin/utils/clientStats';

const daily = useQuery(dailyActivityQuery());
const rhythm = useQuery(weeklyRhythmQuery());
const clients = useQuery(clientStatsQuery());
const accountActivity = useQuery(accountActivityQuery());
const accountSecurity = useQuery(accountSecurityQuery());

const signInSeries = (days: readonly DailyActivity[]) => [
  {
    label: 'Failed',
    color: 'bg-chart-danger',
    values: days.map(({ failedSignIns }) => failedSignIns),
  },
  { label: 'Successful', values: days.map(({ signIns }) => signIns) },
];
</script>

<template>
  <div class="flex flex-col gap-10">
    <BaseSection title="Usage" description="Over the last 28 days.">
      <AdminLoad
        v-slot="{ data }"
        :query="daily"
        error="Couldn’t load the daily figures."
      >
        <div class="grid gap-4 lg:grid-cols-2">
          <AdminDailyCharts
            :days="data"
            :metrics="['activeUsers', 'appOpens']"
          />
        </div>
      </AdminLoad>
      <AdminLoad
        v-slot="{ data }"
        :query="rhythm"
        error="Couldn’t load the weekly rhythm."
      >
        <AdminWeeklyRhythmHeatmap
          title="Active Users per Hour, German Time"
          :rhythm="data"
        />
      </AdminLoad>
    </BaseSection>

    <BaseSection
      v-if="daily.data.value"
      title="Growth"
      description="Over the last 28 days."
    >
      <div class="grid gap-4 lg:grid-cols-3">
        <AdminDailyCharts
          :days="daily.data.value"
          :metrics="['newUsers', 'newGroups', 'newItems']"
        />
      </div>
    </BaseSection>

    <BaseSection
      title="Devices"
      description="What the app was opened on over the last 28 days."
    >
      <AdminLoad
        v-slot="{ data }"
        :query="clients"
        error="Couldn’t load the devices."
      >
        <div class="grid items-start gap-4 lg:grid-cols-3">
          <AdminShareBars
            title="Device"
            :parts="
              data.devices.map(({ device, opens }) => ({
                label: DEVICE_LABELS[device],
                value: opens,
              }))
            "
          />
          <AdminShareBars
            title="Platform"
            :parts="
              data.platforms.map(({ platform, opens }) => ({
                label: PLATFORM_LABELS[platform],
                value: opens,
              }))
            "
          />
          <AdminShareBars
            title="Browser"
            :parts="
              rankedBrowsers(data.browsers).map(({ browser, opens }) => ({
                label: BROWSER_LABELS[browser],
                value: opens,
              }))
            "
          />
        </div>
      </AdminLoad>
    </BaseSection>

    <BaseSection title="Accounts" description="How all of them are used now.">
      <div class="grid items-start gap-4 lg:grid-cols-3">
        <AdminLoad
          v-slot="{ data }"
          :query="accountActivity"
          error="Couldn’t load when accounts were active."
        >
          <AdminShareBars
            title="Last App Open"
            :parts="[
              { label: 'In the last 24 hours', value: data.lastDay },
              { label: '1 to 7 days ago', value: data.lastWeek },
              { label: '1 to 4 weeks ago', value: data.lastFourWeeks },
              { label: 'Longer ago or never', value: data.inactive },
            ]"
          />
        </AdminLoad>
        <AdminLoad
          v-slot="{ data }"
          :query="accountSecurity"
          error="Couldn’t load how accounts are secured."
        >
          <AdminShareBars
            title="Two-Factor and Passkeys"
            :parts="[
              { label: 'Neither', value: data.secondFactor.neither },
              { label: 'Two-factor only', value: data.secondFactor.mfaOnly },
              { label: 'Passkey only', value: data.secondFactor.passkeyOnly },
              { label: 'Both', value: data.secondFactor.both },
            ]"
          />
          <AdminShareBars
            title="Google Sign-In"
            :parts="[
              { label: 'Without Google', value: data.google.notLinked },
              { label: 'Google and a password', value: data.google.linked },
              { label: 'Google, no password', value: data.google.googleOnly },
            ]"
          />
        </AdminLoad>
      </div>
      <AdminDailyBarChart
        v-if="daily.data.value"
        title="Sign-Ins, Last 28 Days"
        :days="daily.data.value.map(({ day }) => day)"
        :series="signInSeries(daily.data.value)"
        summary="share"
      />
    </BaseSection>
  </div>
</template>
