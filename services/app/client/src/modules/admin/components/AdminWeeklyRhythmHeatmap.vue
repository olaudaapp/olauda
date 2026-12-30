<script setup lang="ts">
import { computed, ref } from 'vue';
import AdminChartCard from './AdminChartCard.vue';
import AdminChartPlot from './AdminChartPlot.vue';
import AdminChartSwatch from './AdminChartSwatch.vue';
import type { WeeklyRhythm } from '@/modules/admin/types';
import { formatNumber, timeFormat } from '@/modules/admin/utils/format';
import {
  busiestSlot,
  intensityLevel,
} from '@/modules/admin/utils/weeklyRhythm';
import { topCentreOf } from '@/modules/admin/utils/chartAnchor';

const props = defineProps<{
  title: string;
  rhythm: WeeklyRhythm;
}>();

// The first shade marks slots without anyone.
const SHADES = [
  'bg-chart-empty',
  'bg-chart-faint',
  'bg-chart-soft',
  'bg-chart',
  'bg-chart-strong',
] as const;
// Each label spans the six hour columns after it (`col-span-6`).
const AXIS_HOURS = [0, 6, 12, 18] as const;
// 1 January 2024 was a Monday, so day `n` of the grid is that date plus `n`.
const FIRST_MONDAY_UTC = Date.UTC(2024, 0, 1);
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const HOURS_PER_DAY = 24;

/** The slot pointed at, counted hour by hour from Monday 0:00. */
const activeIndex = ref<number | null>(null);
const cells: (HTMLElement | null)[] = [];

const levels = SHADES.length - 1;
const max = computed(() => Math.max(0, ...props.rhythm.activeUsers.flat()));
const busiest = computed(() => busiestSlot(props.rhythm.activeUsers));

// Formatted in UTC so that daylight saving time never shifts a label.
const shortWeekday = timeFormat({ weekday: 'short', timeZone: 'UTC' });
const longWeekday = timeFormat({ weekday: 'long', timeZone: 'UTC' });

const weekdays = computed(() =>
  props.rhythm.activeUsers.map((_, day) => {
    const date = new Date(FIRST_MONDAY_UTC + day * MS_PER_DAY);
    return {
      short: shortWeekday.format(date),
      long: longWeekday.format(date),
    };
  }),
);

const formatHour = (hour: number) => `${hour}:00`;
const formatHourRange = (hour: number) => `${hour}:00–${hour + 1}:00`;

const formatAverage = (value: number) =>
  formatNumber(value / Math.max(1, props.rhythm.weeks), 1);

const slotAt = (index: number) => {
  const weekday = Math.floor(index / HOURS_PER_DAY);
  const hour = index % HOURS_PER_DAY;
  return {
    day: weekdays.value[weekday]?.long ?? '',
    hours: formatHourRange(hour),
    value: formatAverage(props.rhythm.activeUsers[weekday]?.[hour] ?? 0),
  };
};

const summary = computed(() => {
  if (!busiest.value) return 'No app opens yet';
  const { weekday, hour } = busiest.value;
  return `Busiest ${weekdays.value[weekday]?.short ?? ''} ${formatHourRange(hour)}`;
});

const describe = (index: number) => {
  const { day, hours, value } = slotAt(index);
  return `${day}, ${hours}: ${value} on average`;
};

const anchorOf = (index: number) => topCentreOf(cells[index]!);

const shadeOf = (value: number) =>
  SHADES[intensityLevel(value, max.value, levels)];
</script>

<template>
  <AdminChartCard :title="title" :summary="summary">
    <AdminChartPlot
      v-model:active="activeIndex"
      :label="title"
      :count="rhythm.activeUsers.length * HOURS_PER_DAY"
      :columns="HOURS_PER_DAY"
      :describe="describe"
      :anchor-of="anchorOf"
    >
      <div
        class="grid grid-cols-[auto_repeat(24,minmax(0,1fr))] gap-0.5 items-center"
        aria-hidden="true"
      >
        <template v-for="(hours, weekday) in rhythm.activeUsers" :key="weekday">
          <span class="pr-2 type-caption">
            {{ weekdays[weekday]?.short }}
          </span>
          <div
            v-for="(value, hour) in hours"
            :key="hour"
            :ref="
              (el) =>
                (cells[weekday * HOURS_PER_DAY + hour] =
                  el as HTMLElement | null)
            "
            class="h-4 md:h-6 rounded-sm"
            :class="[
              shadeOf(value),
              activeIndex === weekday * HOURS_PER_DAY + hour
                ? 'outline-2 outline-offset-1 outline-on-ghost'
                : '',
            ]"
            @pointerenter="activeIndex = weekday * HOURS_PER_DAY + hour"
          />
        </template>

        <span />
        <span
          v-for="hour in AXIS_HOURS"
          :key="hour"
          class="col-span-6 pt-1 type-caption"
        >
          {{ formatHour(hour) }}
        </span>
      </div>

      <template #tooltip="{ index }">
        <div class="text-on-ghost-muted">
          {{ slotAt(index).day }}, {{ slotAt(index).hours }}
        </div>
        <div class="font-semibold text-on-ghost">
          {{ slotAt(index).value }} on average
        </div>
      </template>
    </AdminChartPlot>

    <div
      class="flex items-center justify-end gap-1 mt-2 type-caption"
      aria-hidden="true"
    >
      <span class="mr-1">Less</span>
      <AdminChartSwatch v-for="shade in SHADES" :key="shade" :class="shade" />
      <span class="ml-1">More</span>
    </div>

    <!-- Wrapped because the global table styles would undo `sr-only` on the table itself. -->
    <div class="sr-only">
      <table>
        <caption>
          {{
            title
          }}
        </caption>
        <thead>
          <tr>
            <td />
            <th v-for="hour in 24" :key="hour" scope="col">
              {{ formatHourRange(hour - 1) }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(hours, weekday) in rhythm.activeUsers" :key="weekday">
            <th scope="row">{{ weekdays[weekday]?.long }}</th>
            <td v-for="(value, hour) in hours" :key="hour">
              {{ formatAverage(value) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </AdminChartCard>
</template>
