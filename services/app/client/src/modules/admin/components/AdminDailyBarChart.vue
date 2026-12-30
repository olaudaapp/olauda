<script setup lang="ts">
import { computed, ref } from 'vue';
import AdminChartCard from './AdminChartCard.vue';
import AdminChartGrid from './AdminChartGrid.vue';
import AdminChartLegend from './AdminChartLegend.vue';
import AdminChartPlot from './AdminChartPlot.vue';
import AdminChartSwatch from './AdminChartSwatch.vue';
import {
  formatNumber,
  formatShare,
  timeFormat,
} from '@/modules/admin/utils/format';
import { valueScale } from '@/modules/admin/utils/valueScale';
import { topCentreOf } from '@/modules/admin/utils/chartAnchor';

/** One value per day, aligned with the chart's `days`. */
export interface DailySeries {
  label: string;
  values: number[];
  /** A background class, so the swatches match the bars. */
  color?: string;
}

/** What the summary adds to the total: a share is the first series' part of it. */
export type DailySummary = 'total' | 'share';

const props = withDefaults(
  defineProps<{
    title: string;
    days: string[];
    /** Stacked bottom up; more than one gets a legend. */
    series: DailySeries[];
    summary?: DailySummary;
  }>(),
  { summary: 'total' },
);

const activeIndex = ref<number | null>(null);
const bars: (HTMLElement | null)[] = [];

const stacked = computed(() =>
  props.series.map((s) => ({
    ...s,
    color: s.color ?? 'bg-chart',
    total: s.values.reduce((sum, value) => sum + value, 0),
  })),
);

const legend = computed(() =>
  stacked.value.map((s) => ({
    label: s.label,
    summary: formatNumber(s.total),
    swatch: s.color,
  })),
);

const dayTotals = computed(() =>
  props.days.map((_, i) =>
    props.series.reduce((sum, s) => sum + (s.values[i] ?? 0), 0),
  ),
);
const scale = computed(() =>
  valueScale(Math.max(0, ...dayTotals.value), {
    whole: true,
  }),
);
const total = computed(() => dayTotals.value.reduce((sum, v) => sum + v, 0));

// `day` is a calendar date without a time zone; parsing it as UTC and
// formatting in UTC keeps it from shifting a day in western time zones.
const dayFormat = timeFormat({
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const formatDay = (day: string) =>
  dayFormat.format(new Date(`${day}T00:00:00Z`));

const summaryText = computed(() => {
  const totalText = formatNumber(total.value);
  const first = stacked.value[0];
  return props.summary === 'share' && first && total.value
    ? `${totalText}, ${formatShare(first.total / total.value)} ${first.label.toLowerCase()}`
    : totalText;
});

const samplesAt = (index: number) =>
  stacked.value.map(({ label, color, values }) => ({
    label,
    color,
    value: values[index] ?? 0,
  }));

const describe = (index: number) => {
  const day = formatDay(props.days[index]!);
  if (stacked.value.length === 1)
    return `${day}: ${formatNumber(dayTotals.value[index]!)}`;
  return `${day}: ${samplesAt(index)
    .map(({ label, value }) => `${label} ${formatNumber(value)}`)
    .join(', ')}`;
};

const anchorOf = (index: number) => topCentreOf(bars[index]!);
</script>

<template>
  <AdminChartCard :title="title" :summary="summaryText">
    <AdminChartPlot
      v-model:active="activeIndex"
      :label="title"
      :count="days.length"
      :describe="describe"
      :anchor-of="anchorOf"
    >
      <AdminChartGrid
        aria-hidden="true"
        :ticks="scale.ticks"
        :top="scale.top"
        :format="formatNumber"
      >
        <div class="relative flex items-end gap-0.5 h-full">
          <div
            v-for="(day, i) in days"
            :key="day"
            class="flex-1 h-full flex items-end"
            @pointerenter="activeIndex = i"
          >
            <!-- A rounded top shorter than its radius renders as a blurry sliver,
                 so empty days get a flat stub and others at least the radius.
                 Each segment keeps a pixel, so a small part never vanishes. -->
            <div
              :ref="(el) => (bars[i] = el as HTMLElement | null)"
              class="w-full flex flex-col-reverse"
              :class="
                dayTotals[i]
                  ? 'rounded-t-sm overflow-hidden min-h-1'
                  : ['h-px', stacked.at(-1)?.color]
              "
              :style="
                dayTotals[i]
                  ? { height: `${(dayTotals[i] / scale.top) * 100}%` }
                  : undefined
              "
            >
              <template v-for="s in stacked" :key="s.label">
                <div
                  v-if="s.values[i]"
                  class="basis-0 min-h-px"
                  :class="s.color"
                  :style="{ flexGrow: s.values[i] }"
                />
              </template>
            </div>
          </div>
        </div>

        <template #axis>
          <div class="flex justify-between type-caption">
            <span>{{ days.length ? formatDay(days[0]!) : '' }}</span>
            <span>{{ days.length ? formatDay(days.at(-1)!) : '' }}</span>
          </div>
        </template>
      </AdminChartGrid>

      <template #tooltip="{ index }">
        <div class="text-on-ghost-muted">
          {{ formatDay(days[index]!) }}
        </div>
        <template v-if="stacked.length > 1">
          <div
            v-for="sample in samplesAt(index)"
            :key="sample.label"
            class="flex items-center gap-2"
          >
            <AdminChartSwatch :class="sample.color" />
            <span class="font-semibold text-on-ghost">{{
              formatNumber(sample.value)
            }}</span>
            <span class="text-on-ghost-muted">{{ sample.label }}</span>
          </div>
        </template>
        <div v-else class="font-semibold text-on-ghost">
          {{ formatNumber(dayTotals[index]!) }}
        </div>
      </template>
    </AdminChartPlot>

    <AdminChartLegend v-if="stacked.length > 1" :items="legend" />

    <!-- Wrapped because the global table styles would undo `sr-only` on the table itself. -->
    <div class="sr-only">
      <table>
        <caption>
          {{
            title
          }}
        </caption>
        <thead v-if="stacked.length > 1">
          <tr>
            <td />
            <th v-for="s in stacked" :key="s.label" scope="col">
              {{ s.label }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(day, i) in days" :key="day">
            <th scope="row">{{ formatDay(day) }}</th>
            <td v-for="s in stacked" :key="s.label">
              {{ formatNumber(s.values[i] ?? 0) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </AdminChartCard>
</template>
