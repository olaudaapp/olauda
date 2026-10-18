<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import AdminChartCard from './AdminChartCard.vue';
import AdminChartPlot from './AdminChartPlot.vue';

export interface DailyPoint {
  day: string;
  value: number;
}

/** How the summary condenses the series: counts of events add up,
 *  counts of distinct users per day do not. */
export type DailySummary = 'total' | 'average';

const props = withDefaults(
  defineProps<{
    title: string;
    points: DailyPoint[];
    summary?: DailySummary;
  }>(),
  { summary: 'total' },
);

const { t, n, locale } = useI18n();

const activeIndex = ref<number | null>(null);
const bars: (HTMLElement | null)[] = [];

const maxValue = computed(() =>
  Math.max(0, ...props.points.map((p) => p.value)),
);
const total = computed(() => props.points.reduce((sum, p) => sum + p.value, 0));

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
  if (props.summary === 'total') {
    return t('admin.overview.chart.total', { count: n(total.value) });
  }
  const average = props.points.length ? total.value / props.points.length : 0;
  return t('admin.overview.chart.average', {
    value: n(average, { maximumFractionDigits: 1 }),
  });
});

const describe = (index: number) => {
  const point = props.points[index]!;
  return `${formatDay(point.day)}: ${n(point.value)}`;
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
      :count="points.length"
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
            v-for="(point, i) in points"
            :key="point.day"
            class="flex-1 h-full flex items-end"
            @pointerenter="activeIndex = i"
          >
            <!-- A rounded top shorter than its radius renders as a blurry sliver,
                 so empty days get a flat stub and others at least the radius. -->
            <div
              :ref="(el) => (bars[i] = el as HTMLElement | null)"
              class="w-full bg-accent transition-opacity"
              :class="[
                point.value ? 'rounded-t min-h-1' : 'h-px',
                activeIndex === null || activeIndex === i
                  ? 'opacity-100'
                  : 'opacity-40',
              ]"
              :style="
                point.value
                  ? { height: `${(point.value / maxValue) * 100}%` }
                  : undefined
              "
            />
          </div>
        </div>

        <div class="flex justify-between text-xs text-on-ghost-muted mt-1">
          <span>{{ points.length ? formatDay(points[0]!.day) : '' }}</span>
          <span>{{ points.length ? formatDay(points.at(-1)!.day) : '' }}</span>
        </div>
      </div>

      <template #tooltip="{ index }">
        <div class="text-on-ghost-muted">
          {{ formatDay(points[index]!.day) }}
        </div>
        <div class="font-semibold text-on-ghost">
          {{ n(points[index]!.value) }}
        </div>
      </template>
    </AdminChartPlot>

    <!-- Wrapped because the global table styles would undo `sr-only` on the table itself. -->
    <div class="sr-only">
      <table>
        <caption>
          {{
            title
          }}
        </caption>
        <tbody>
          <tr v-for="point in points" :key="point.day">
            <th scope="row">{{ formatDay(point.day) }}</th>
            <td>{{ n(point.value) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </AdminChartCard>
</template>
