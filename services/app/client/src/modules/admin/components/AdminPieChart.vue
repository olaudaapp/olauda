<script setup lang="ts">
import { computed, ref, useId, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  pieArcs,
  pieLabels,
  pointOnCircle,
  roundedPercents,
  sectorPath,
} from '@/modules/admin/utils/pieChart';
import AdminChartCard from './AdminChartCard.vue';
import AdminChartPlot from './AdminChartPlot.vue';
import AdminChartSwatch from './AdminChartSwatch.vue';

export interface PieSlice {
  key: string;
  label: string;
  value: number;
}

const props = defineProps<{
  title: string;
  /** Disjoint parts of one whole; the pie orders them by size. */
  slices: PieSlice[];
}>();

const { t, n, locale } = useI18n();

// Fixed pixel geometry, so the percentages keep the size of the text around them.
const LABEL_GEOMETRY = {
  radius: 56,
  lineLength: 12,
  gap: 3,
  labelHeight: 14,
};
/** Roughly how wide a character of a percentage is at `text-xs`. */
const LABEL_CHAR_WIDTH = 7;
/** How far from the centre a tooltip points into its slice. */
const ANCHOR_RADIUS = LABEL_GEOMETRY.radius * 0.6;
/** From the largest slice down; any beyond these share the last. */
const SLICE_COLORS = [
  'text-chart-strong',
  'text-chart',
  'text-chart-soft',
  'text-chart-faint',
] as const;

const svgRef = useTemplateRef('svg');
const lineMaskId = useId();
const activeIndex = ref<number | null>(null);

const percentFormat = computed(
  () =>
    new Intl.NumberFormat(locale.value, {
      style: 'percent',
      maximumFractionDigits: 0,
    }),
);

// Largest first from 12 o'clock, clockwise down to the smallest. The colours
// follow the same order, so pie and legend read alike.
const shares = computed(() => {
  const sorted = props.slices.toSorted((a, b) => b.value - a.value);
  const arcs = pieArcs(sorted.map((slice) => slice.value));
  const percents = roundedPercents(arcs.map((arc) => arc.fraction));
  const format = percentFormat.value;

  return sorted.map((slice, i) => {
    const arc = arcs[i]!;
    const percent = percents[i]!;
    return {
      ...slice,
      arc,
      // A slice too thin to round to 1 % is still there.
      percent:
        percent || !arc.fraction
          ? format.format(percent / 100)
          : `<${format.format(0.01)}`,
      color: SLICE_COLORS[Math.min(i, SLICE_COLORS.length - 1)]!,
    };
  });
});

/** The slices that take up room, the ones the pointer and keyboard can reach. */
const drawn = computed(() =>
  shares.value
    .filter((share) => share.arc.fraction > 0)
    .map((share) => ({
      ...share,
      middle: share.arc.start + share.arc.fraction / 2,
      path: sectorPath(LABEL_GEOMETRY.radius, share.arc),
      labelWidth: share.percent.length * LABEL_CHAR_WIDTH,
    })),
);

const layout = computed(() =>
  pieLabels(
    drawn.value.map(({ arc, labelWidth }) => ({ arc, width: labelWidth })),
    LABEL_GEOMETRY,
  ),
);

// Centred on the pie, and as large as the labels need on any side.
const view = computed(() => {
  const { halfWidth, halfHeight } = layout.value;
  return {
    halfWidth,
    halfHeight,
    width: 2 * halfWidth,
    height: 2 * halfHeight,
    box: `${-halfWidth} ${-halfHeight} ${2 * halfWidth} ${2 * halfHeight}`,
  };
});

const activeKey = computed(() =>
  activeIndex.value === null ? null : drawn.value[activeIndex.value]?.key,
);

function pointAt(key: string) {
  const index = drawn.value.findIndex((slice) => slice.key === key);
  if (index !== -1) activeIndex.value = index;
}

const describe = (index: number) => {
  const slice = drawn.value[index]!;
  return `${slice.label}: ${slice.percent}, ${n(slice.value)}`;
};

function anchorOf(index: number) {
  const rect = svgRef.value!.getBoundingClientRect();
  const { width, halfWidth, halfHeight } = view.value;
  const scale = rect.width / width;
  const point = pointOnCircle(ANCHOR_RADIUS, drawn.value[index]!.middle);
  return {
    x: rect.left + (halfWidth + point.x) * scale,
    y: rect.top + (halfHeight + point.y) * scale,
  };
}
</script>

<template>
  <AdminChartCard :title="title">
    <AdminChartPlot
      v-model:active="activeIndex"
      class="@container"
      :label="title"
      :count="drawn.length"
      :describe="describe"
      :anchor-of="anchorOf"
    >
      <div
        class="flex flex-col items-center gap-x-6 gap-y-3 @sm:flex-row"
        aria-hidden="true"
      >
        <svg
          ref="svg"
          class="max-w-full h-auto shrink-0"
          :width="view.width"
          :height="view.height"
          :viewBox="view.box"
        >
          <template v-if="drawn.length">
            <!-- Outlined in its own colour, so anti-aliasing leaves no hairline
                 of the background between neighbouring slices. -->
            <path
              v-for="(slice, i) in drawn"
              :key="slice.key"
              :d="slice.path"
              stroke-linejoin="round"
              class="fill-current stroke-current"
              :class="slice.color"
              @pointerenter="activeIndex = i"
            />
            <!-- Labels of neighbouring thin slices sit one behind the other on
                 lines that all point at the centre; left out where a label is,
                 no line crosses the one in front. -->
            <mask
              :id="lineMaskId"
              maskUnits="userSpaceOnUse"
              :x="-view.halfWidth"
              :y="-view.halfHeight"
              :width="view.width"
              :height="view.height"
            >
              <rect
                :x="-view.halfWidth"
                :y="-view.halfHeight"
                :width="view.width"
                :height="view.height"
                fill="white"
              />
              <rect
                v-for="(label, i) in layout.labels"
                :key="drawn[i]!.key"
                :x="label.center.x - drawn[i]!.labelWidth / 2"
                :y="label.center.y - LABEL_GEOMETRY.labelHeight / 2"
                :width="drawn[i]!.labelWidth"
                :height="LABEL_GEOMETRY.labelHeight"
                fill="black"
              />
            </mask>
            <g :mask="`url(#${lineMaskId})`" class="stroke-on-ghost-subtle">
              <line
                v-for="(label, i) in layout.labels"
                :key="drawn[i]!.key"
                :x1="label.line[0].x"
                :y1="label.line[0].y"
                :x2="label.line[1].x"
                :y2="label.line[1].y"
              />
            </g>
            <text
              v-for="(label, i) in layout.labels"
              :key="drawn[i]!.key"
              :x="label.center.x"
              :y="label.center.y"
              text-anchor="middle"
              dominant-baseline="central"
              class="fill-on-ghost text-xs font-medium tabular-nums"
            >
              {{ drawn[i]!.percent }}
            </text>
          </template>
          <template v-else>
            <circle :r="LABEL_GEOMETRY.radius" class="fill-chart-empty" />
            <text
              text-anchor="middle"
              dominant-baseline="central"
              class="fill-on-ghost-muted text-xs"
            >
              {{ t('admin.charts.no_data') }}
            </text>
          </template>
        </svg>

        <ul
          class="flex min-w-0 flex-wrap justify-center gap-x-4 gap-y-1.5 p-0 list-none text-sm @sm:flex-col"
        >
          <li
            v-for="share in shares"
            :key="share.key"
            class="flex items-center gap-2 transition-opacity"
            :class="{
              'opacity-40':
                !share.arc.fraction ||
                (activeKey !== null && activeKey !== share.key),
            }"
            @pointerenter="pointAt(share.key)"
          >
            <AdminChartSwatch class="bg-current" :class="share.color" />
            <span class="text-on-ghost-muted">{{ share.label }}</span>
          </li>
        </ul>
      </div>

      <template #tooltip="{ index }">
        <div class="flex items-center gap-2">
          <AdminChartSwatch class="bg-current" :class="drawn[index]!.color" />
          <span class="font-semibold text-on-ghost">
            {{ drawn[index]!.percent }}
          </span>
          <span class="text-on-ghost-muted">{{ n(drawn[index]!.value) }}</span>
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
          <tr v-for="share in shares" :key="share.key">
            <th scope="row">{{ share.label }}</th>
            <td>{{ n(share.value) }}</td>
            <td>{{ share.percent }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </AdminChartCard>
</template>
