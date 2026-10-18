<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  pieArcs,
  pieLabels,
  pointOnCircle,
  rampShare,
  roundedPercents,
  sectorPath,
} from '@/modules/admin/utils/pieChart';
import AdminChartCard from './AdminChartCard.vue';
import AdminChartPlot from './AdminChartPlot.vue';

export interface PieSlice {
  key: string;
  label: string;
  value: number;
}

const props = defineProps<{
  title: string;
  /**
   * Disjoint parts of one whole, drawn clockwise from the top. Ordered from the
   * one that matters most to the one that matters least: the colours run from
   * the strongest blue to the softest in that order.
   */
  slices: PieSlice[];
}>();

const { t, n, locale } = useI18n();

// Fixed pixel geometry, so the percentages keep the size of the text around them.
const RADIUS = 56;
const ELBOW = RADIUS + 12;
const LABEL_GEOMETRY = {
  lineStart: RADIUS + 4,
  elbow: ELBOW,
  arm: RADIUS + 24,
  lineHeight: 14,
  maxOffset: ELBOW,
};
const LABEL_GAP = 4;
const LABEL_WIDTH = 44;
const VIEW_WIDTH = 2 * (LABEL_GEOMETRY.arm + LABEL_GAP + LABEL_WIDTH);
const VIEW_HEIGHT =
  2 * (LABEL_GEOMETRY.maxOffset + LABEL_GEOMETRY.lineHeight / 2);
/** How far the slice pointed at moves out of the pie. */
const POP_OUT = 3;
/** How far from the centre a tooltip points into its slice. */
const ANCHOR_RADIUS = RADIUS * 0.6;

const svgRef = useTemplateRef('svg');
const activeIndex = ref<number | null>(null);

const percentFormat = computed(
  () =>
    new Intl.NumberFormat(locale.value, {
      style: 'percent',
      maximumFractionDigits: 0,
    }),
);

const shares = computed(() => {
  const arcs = pieArcs(props.slices.map((slice) => slice.value));
  const percents = roundedPercents(arcs.map((arc) => arc.fraction));
  const format = percentFormat.value;

  return props.slices.map((slice, i) => {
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
      color: `color-mix(in oklch, var(--color-chart-strong) ${rampShare(i, props.slices.length)}%, var(--color-chart-soft))`,
    };
  });
});

/** The slices that take up room, the ones the pointer and keyboard can reach. */
const drawn = computed(() => {
  const visible = shares.value.filter((share) => share.arc.fraction > 0);
  const labels = pieLabels(
    visible.map((share) => share.arc),
    LABEL_GEOMETRY,
  );
  return visible.map((share, i) => {
    const label = labels[i]!;
    const middle = share.arc.start + share.arc.fraction / 2;
    const pop = pointOnCircle(POP_OUT, middle);
    return {
      ...share,
      middle,
      path: sectorPath(RADIUS, share.arc),
      popOut: `translate(${pop.x}px, ${pop.y}px)`,
      line: label.line.map(({ x, y }) => `${x},${y}`).join(' '),
      labelX: label.anchor.x + (label.side === 'left' ? -LABEL_GAP : LABEL_GAP),
      labelY: label.anchor.y,
      textAnchor: label.side === 'left' ? 'end' : 'start',
    };
  });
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
  const scale = rect.width / VIEW_WIDTH;
  const point = pointOnCircle(ANCHOR_RADIUS, drawn.value[index]!.middle);
  return {
    x: rect.left + (VIEW_WIDTH / 2 + point.x) * scale,
    y: rect.top + (VIEW_HEIGHT / 2 + point.y) * scale,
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
          :width="VIEW_WIDTH"
          :height="VIEW_HEIGHT"
          :viewBox="`${-VIEW_WIDTH / 2} ${-VIEW_HEIGHT / 2} ${VIEW_WIDTH} ${VIEW_HEIGHT}`"
        >
          <template v-if="drawn.length">
            <!-- The surface-coloured outline parts neighbouring slices whose
                 blues alone are too alike to tell apart. -->
            <path
              v-for="(slice, i) in drawn"
              :key="slice.key"
              :d="slice.path"
              class="stroke-surface stroke-2 transition-transform duration-150 ease-out motion-reduce:transition-none"
              stroke-linejoin="round"
              :style="{
                fill: slice.color,
                transform: activeIndex === i ? slice.popOut : undefined,
              }"
              @pointerenter="activeIndex = i"
            />
            <g v-for="slice in drawn" :key="slice.key">
              <polyline
                :points="slice.line"
                class="fill-none stroke-on-ghost-subtle"
              />
              <text
                :x="slice.labelX"
                :y="slice.labelY"
                :text-anchor="slice.textAnchor"
                dominant-baseline="central"
                class="fill-on-ghost text-xs font-medium tabular-nums"
              >
                {{ slice.percent }}
              </text>
            </g>
          </template>
          <template v-else>
            <circle :r="RADIUS" class="fill-ghost-border" />
            <text
              text-anchor="middle"
              dominant-baseline="central"
              class="fill-on-ghost-muted text-xs"
            >
              {{ t('admin.overview.no_data') }}
            </text>
          </template>
        </svg>

        <ul
          class="flex min-w-0 flex-wrap justify-center gap-x-4 gap-y-1.5 m-0 p-0 list-none text-sm @sm:flex-col"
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
            <span
              class="size-2.5 shrink-0 rounded-sm"
              :style="{ background: share.color }"
            />
            <span class="text-on-ghost-muted">{{ share.label }}</span>
          </li>
        </ul>
      </div>

      <template #tooltip="{ index }">
        <div class="flex items-center gap-2">
          <span
            class="size-2.5 rounded-sm"
            :style="{ background: drawn[index]!.color }"
          />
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
