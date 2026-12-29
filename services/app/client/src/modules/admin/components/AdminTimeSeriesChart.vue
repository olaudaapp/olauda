<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useElementSize } from '@vueuse/core';
import AdminChartCard from './AdminChartCard.vue';
import AdminChartGrid from './AdminChartGrid.vue';
import AdminChartPlot from './AdminChartPlot.vue';
import AdminChartSwatch from './AdminChartSwatch.vue';
import { averageOf, totalOf } from '@/modules/admin/utils/metricFormat';
import { timeTicks } from '@/modules/admin/utils/timeTicks';
import { valueScale } from '@/modules/admin/utils/valueScale';
import type { MetricPoint } from '@/modules/admin/types';
import { clamp } from '@/common/utils/clamp';

export interface ChartSeries {
  label: string;
  points: MetricPoint[];
}

/** What the legend sums each series up as: rates and loads average, counts of events add up. */
export type SeriesSummary = 'average' | 'total';

const props = withDefaults(
  defineProps<{
    title: string;
    /** Up to two series that share the time axis, e.g. received and sent. */
    series: ChartSeries[];
    /** The window in Unix seconds, so the axis spans it even where data is missing. */
    start: number;
    end: number;
    /** A fixed top of the scale, e.g. 200 % for two vCPUs; the highest value otherwise. */
    max?: number;
    format: (value: number) => string;
    /** Each point is a whole day at its local midnight, so no clock time is shown for it. */
    daily?: boolean;
    /** Values count things, so gridlines fall on whole numbers. */
    whole?: boolean;
    summary?: SeriesSummary;
  }>(),
  { summary: 'average' },
);

const { t, locale } = useI18n();

// The second series is dashed as well, so the two never rely on colour alone.
const SERIES_STYLES = [
  { color: 'text-chart', dashed: false },
  { color: 'text-chart-strong', dashed: true },
] as const;
const styleOf = (index: number) => SERIES_STYLES[index % SERIES_STYLES.length]!;

// The SVG draws in its own coordinates and is stretched to the plot's size;
// strokes keep their width through `vector-effect`.
const VIEW_WIDTH = 1000;
const VIEW_HEIGHT = 100;
const HOUR_SECONDS = 60 * 60;
const DAY_SECONDS = 24 * HOUR_SECONDS;
const WEEK_SECONDS = 7 * DAY_SECONDS;
const CLOCK_TIME = { hour: '2-digit', minute: '2-digit' } as const;
/** The least room an axis label gets, in px; also kept clear at either end of the axis. */
const MIN_TICK_SPACING = 80;
const MAX_GRID_STEPS = 4;

const plotRef = ref<HTMLElement | null>(null);
const { width: plotWidth } = useElementSize(plotRef);
const activeIndex = ref<number | null>(null);

const scale = computed(() => {
  let highest = 0;
  for (const { points } of props.series) {
    for (const { value } of points) {
      if (value != null && value > highest) highest = value;
    }
  }
  return valueScale(highest, {
    maxSteps: MAX_GRID_STEPS,
    top: props.max,
    whole: props.whole,
  });
});
const scaleMax = computed(() => scale.value.top || 1);

const toX = (timestamp: number) =>
  ((timestamp - props.start) / (props.end - props.start)) * VIEW_WIDTH;
const toY = (value: number) =>
  VIEW_HEIGHT - Math.min(value / scaleMax.value, 1) * VIEW_HEIGHT;

/** The unbroken runs of a series; a gap ends one and the next value starts another. */
function segmentsOf(points: readonly MetricPoint[]) {
  const segments: [number, number][][] = [];
  let current: [number, number][] = [];
  for (const { timestamp, value } of points) {
    if (value == null) {
      if (current.length) segments.push(current);
      current = [];
    } else {
      current.push([toX(timestamp), toY(value)]);
    }
  }
  if (current.length) segments.push(current);
  return segments;
}

const coordinates = (run: [number, number][]) =>
  run.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L');

// Drawn in reverse so the first series, the one in the main colour, stays on top.
const paths = computed(() =>
  props.series
    .map(({ points }, i) => {
      const segments = segmentsOf(points);
      return {
        ...styleOf(i),
        line: segments.map((run) => `M${coordinates(run)}`).join(''),
        area: segments
          .map(
            (run) =>
              `M${run[0]![0].toFixed(1)},${VIEW_HEIGHT}L${coordinates(run)}` +
              `L${run.at(-1)![0].toFixed(1)},${VIEW_HEIGHT}Z`,
          )
          .join(''),
      };
    })
    .reverse(),
);

// Every series is sampled at the same instants, so the longest one
// carries the time axis the pointer snaps to, and an index into it finds the
// matching sample in every series.
const timeline = computed(() =>
  props.series
    .reduce<MetricPoint[]>(
      (longest, { points }) =>
        points.length > longest.length ? points : longest,
      [],
    )
    .map(({ timestamp }) => timestamp),
);

function nearestIndex(timestamp: number) {
  const times = timeline.value;
  let low = 0;
  let high = times.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (times[mid]! < timestamp) low = mid + 1;
    else high = mid;
  }
  const previous = low - 1;
  return previous >= 0 && timestamp - times[previous]! < times[low]! - timestamp
    ? previous
    : low;
}

function onPointerMove(event: PointerEvent) {
  const plot = plotRef.value;
  if (!plot || !timeline.value.length) return;
  const { left, width } = plot.getBoundingClientRect();
  const fraction = clamp((event.clientX - left) / width, 0, 1);
  activeIndex.value = nearestIndex(
    props.start + fraction * (props.end - props.start),
  );
}

const activeTimestamp = computed(() =>
  activeIndex.value === null
    ? null
    : (timeline.value[activeIndex.value] ?? null),
);
const activeLeft = computed(() =>
  activeTimestamp.value === null
    ? null
    : `${(toX(activeTimestamp.value) / VIEW_WIDTH) * 100}%`,
);

const span = computed(() => props.end - props.start);

// As many round times as the plot's width has room for, labelled no finer than
// their spacing: clock times within a day, days beyond.
const ticks = computed(() => {
  const width = plotWidth.value;
  const { unit, timestamps } = timeTicks(
    props.start,
    props.end,
    Math.floor(width / MIN_TICK_SPACING),
  );
  const format = new Intl.DateTimeFormat(
    locale.value,
    unit !== 'day'
      ? CLOCK_TIME
      : span.value <= WEEK_SECONDS
        ? { weekday: 'short', day: 'numeric' }
        : { day: 'numeric', month: 'short' },
  );
  const edge = MIN_TICK_SPACING / 2;

  return timestamps
    .map((timestamp) => ({
      timestamp,
      fraction: toX(timestamp) / VIEW_WIDTH,
    }))
    .filter(({ fraction }) => {
      const x = fraction * width;
      return x >= edge && x <= width - edge;
    })
    .map(({ timestamp, fraction }) => ({
      timestamp,
      left: `${fraction * 100}%`,
      label: format.format(timestamp * 1000),
    }));
});

const timeFormat = computed(() => {
  const date = { weekday: 'short', day: '2-digit', month: 'short' } as const;
  return new Intl.DateTimeFormat(
    locale.value,
    props.daily
      ? date
      : span.value <= HOUR_SECONDS
        ? CLOCK_TIME
        : span.value <= DAY_SECONDS
          ? { weekday: 'short', ...CLOCK_TIME }
          : { ...date, ...CLOCK_TIME },
  );
});
const formatOrDash = (value: number | null) =>
  value === null ? '–' : props.format(value);

const summarize = computed(() =>
  props.summary === 'total' ? totalOf : averageOf,
);

// A single series needs no legend: its summary stands next to the title.
const legend = computed(() =>
  props.series.map(({ label, points }, i) => ({
    label,
    ...styleOf(i),
    summary: formatOrDash(
      summarize.value(points.map(({ value }) => value ?? null)),
    ),
  })),
);

const headerSummary = computed(() => {
  if (legend.value.length !== 1) {
    return t(`admin.charts.series_summary.${props.summary}`);
  }
  const value = legend.value[0]!.summary;
  if (props.summary === 'total') {
    return t('admin.charts.total', { count: value });
  }
  return t('admin.charts.average', { value });
});

/** Every series at one instant, with the value's height in the plot where there is one. */
function samplesAt(index: number) {
  return props.series.map(({ label, points }, i) => {
    const value = points[index]?.value ?? null;
    return {
      label,
      ...styleOf(i),
      value,
      formatted: formatOrDash(value),
      top: value === null ? null : toY(value) / VIEW_HEIGHT,
    };
  });
}

const activeSamples = computed(() =>
  activeIndex.value === null ? [] : samplesAt(activeIndex.value),
);

const formatTimeAt = (index: number) =>
  timeFormat.value.format(timeline.value[index]! * 1000);

const describe = (index: number) =>
  `${formatTimeAt(index)}: ${samplesAt(index)
    .map(({ label, formatted }) => `${label} ${formatted}`)
    .join(', ')}`;

// The tooltip points at the highest value, so it covers none of the lines.
function anchorOf(index: number) {
  const rect = plotRef.value!.getBoundingClientRect();
  const tops = samplesAt(index).flatMap(({ top }) =>
    top === null ? [] : [top],
  );
  const x = toX(timeline.value[index]!) / VIEW_WIDTH;
  const y = tops.length ? Math.min(...tops) : 0;
  return { x: rect.left + x * rect.width, y: rect.top + y * rect.height };
}
</script>

<template>
  <AdminChartCard :title="title" :summary="headerSummary">
    <AdminChartPlot
      v-model:active="activeIndex"
      :label="title"
      :count="timeline.length"
      :describe="describe"
      :anchor-of="anchorOf"
    >
      <AdminChartGrid
        aria-hidden="true"
        :ticks="scale.ticks"
        :top="scale.top"
        :format="format"
      >
        <div
          ref="plotRef"
          class="relative h-full"
          @pointermove="onPointerMove"
          @pointerdown="onPointerMove"
        >
          <svg
            class="absolute inset-0 size-full overflow-visible"
            :viewBox="`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`"
            preserveAspectRatio="none"
          >
            <g v-for="path in paths" :key="path.color" :class="path.color">
              <path :d="path.area" class="fill-chart-area" />
              <path
                :d="path.line"
                class="fill-none stroke-current"
                stroke-width="1.5"
                :stroke-dasharray="path.dashed ? '4 3' : undefined"
                stroke-linejoin="round"
                vector-effect="non-scaling-stroke"
              />
            </g>
          </svg>

          <template v-if="activeLeft !== null">
            <div
              class="absolute inset-y-0 w-px bg-chart-grid"
              :style="{ left: activeLeft }"
            />
            <template v-for="sample in activeSamples" :key="sample.label">
              <div
                v-if="sample.top !== null"
                class="absolute size-2 -translate-1/2 rounded-full bg-current ring-2 ring-surface"
                :class="sample.color"
                :style="{ left: activeLeft, top: `${sample.top * 100}%` }"
              />
            </template>
          </template>
        </div>

        <template #axis>
          <div class="relative h-4 type-caption">
            <span
              v-for="tick in ticks"
              :key="tick.timestamp"
              class="absolute -translate-x-1/2 whitespace-nowrap"
              :style="{ left: tick.left }"
            >
              {{ tick.label }}
            </span>
          </div>
        </template>
      </AdminChartGrid>

      <template #tooltip="{ index }">
        <div class="text-on-ghost-muted">{{ formatTimeAt(index) }}</div>
        <div v-if="series.length === 1" class="font-semibold text-on-ghost">
          {{ samplesAt(index)[0]!.formatted }}
        </div>
        <template v-else>
          <div
            v-for="sample in samplesAt(index)"
            :key="sample.label"
            class="flex items-center gap-2"
          >
            <AdminChartSwatch class="bg-current" :class="sample.color" />
            <span class="font-semibold text-on-ghost">{{
              sample.formatted
            }}</span>
            <span class="text-on-ghost-muted">{{ sample.label }}</span>
          </div>
        </template>
      </template>
    </AdminChartPlot>

    <ul
      v-if="legend.length > 1"
      class="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-sm"
    >
      <li
        v-for="item in legend"
        :key="item.label"
        class="flex items-center gap-1.5"
      >
        <AdminChartSwatch class="bg-current" :class="item.color" />
        <span class="text-on-ghost-muted">{{ item.label }}</span>
        <span class="font-medium tabular-nums">{{ item.summary }}</span>
      </li>
    </ul>
  </AdminChartCard>
</template>
