<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import AdminChartCard from './AdminChartCard.vue';
import AdminChartPlot from './AdminChartPlot.vue';
import AdminChartSwatch from './AdminChartSwatch.vue';

/** One value per day, aligned with the chart's `days`. */
export interface DailySeries {
  label: string;
  values: number[];
  /** A background class, so the swatches match the bars. */
  color?: string;
}

/** How the summary condenses the series: counts of events add up, counts of
 *  distinct users per day do not, and a share is the first series' part of
 *  the total. */
export type DailySummary = 'total' | 'average' | 'share';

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

const { t, n, locale } = useI18n();

const activeIndex = ref<number | null>(null);
const bars: (HTMLElement | null)[] = [];

const stacked = computed(() =>
  props.series.map((s) => ({
    ...s,
    color: s.color ?? 'bg-accent',
    total: s.values.reduce((sum, value) => sum + value, 0),
  })),
);

const dayTotals = computed(() =>
  props.days.map((_, i) =>
    props.series.reduce((sum, s) => sum + (s.values[i] ?? 0), 0),
  ),
);
const maxValue = computed(() => Math.max(0, ...dayTotals.value));
const total = computed(() => dayTotals.value.reduce((sum, v) => sum + v, 0));

const dayFormat = computed(
  () =>
    // `day` is a calendar date without a time zone; parsing it as UTC and
    // formatting in UTC keeps it from shifting a day in western time zones.
    new Intl.DateTimeFormat(locale.value, {
      day: '2-digit',
      month: 'short',
      timeZone: 'UTC',
    }),
);
const formatDay = (day: string) =>
  dayFormat.value.format(new Date(`${day}T00:00:00Z`));

const summaryText = computed(() => {
  const totalText = t('admin.overview.chart.total', { count: n(total.value) });
  if (props.summary === 'average') {
    const average = props.days.length ? total.value / props.days.length : 0;
    return t('admin.overview.chart.average', {
      value: n(average, { maximumFractionDigits: 1 }),
    });
  }
  const first = stacked.value[0];
  if (props.summary === 'share' && first && total.value) {
    return t('admin.overview.chart.share', {
      total: totalText,
      label: first.label,
      share: n(first.total / total.value, {
        style: 'percent',
        maximumFractionDigits: 1,
      }),
    });
  }
  return totalText;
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
    return `${day}: ${n(dayTotals.value[index]!)}`;
  return `${day}: ${samplesAt(index)
    .map(({ label, value }) => `${label} ${n(value)}`)
    .join(', ')}`;
};

function anchorOf(index: number) {
  const rect = bars[index]!.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top };
}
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
      <div aria-hidden="true">
        <!-- The tallest bar reaches the dashed line, labelled with its value. -->
        <div
          class="relative flex items-end gap-0.5 h-24 mt-4 border-b border-ghost-border"
        >
          <template v-if="maxValue">
            <div
              class="absolute inset-x-0 top-0 border-t border-dashed border-ghost-border"
            />
            <span
              class="absolute bottom-full left-0 mb-0.5 text-2xs text-on-ghost-subtle tabular-nums"
            >
              {{ n(maxValue) }}
            </span>
          </template>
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
                  ? 'rounded-t overflow-hidden min-h-1'
                  : ['h-px', stacked.at(-1)?.color]
              "
              :style="
                dayTotals[i]
                  ? { height: `${(dayTotals[i] / maxValue) * 100}%` }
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

        <div class="flex justify-between text-xs text-on-ghost-muted mt-1">
          <span>{{ days.length ? formatDay(days[0]!) : '' }}</span>
          <span>{{ days.length ? formatDay(days.at(-1)!) : '' }}</span>
        </div>
      </div>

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
              n(sample.value)
            }}</span>
            <span class="text-on-ghost-muted">{{ sample.label }}</span>
          </div>
        </template>
        <div v-else class="font-semibold text-on-ghost">
          {{ n(dayTotals[index]!) }}
        </div>
      </template>
    </AdminChartPlot>

    <ul
      v-if="stacked.length > 1"
      class="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-sm"
    >
      <li v-for="s in stacked" :key="s.label" class="flex items-center gap-1.5">
        <AdminChartSwatch :class="s.color" />
        <span class="text-on-ghost-muted">{{ s.label }}</span>
        <span class="font-medium tabular-nums">{{ n(s.total) }}</span>
      </li>
    </ul>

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
              {{ n(s.values[i] ?? 0) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </AdminChartCard>
</template>
