<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import AdminChartCard from './AdminChartCard.vue';
import AdminChartGrid from './AdminChartGrid.vue';
import AdminChartPlot from './AdminChartPlot.vue';
import { valueScale } from '@/modules/admin/utils/valueScale';

/** One part of a whole, drawn as its own bar. */
export interface CategoryBar {
  key: string;
  label: string;
  value: number;
}

const props = defineProps<{
  title: string;
  /** Counts that add up to the total, in the order they are drawn. */
  bars: CategoryBar[];
}>();

const MAX_GRID_STEPS = 4;

const { t, n } = useI18n();

const activeIndex = ref<number | null>(null);
const barRefs: (HTMLElement | null)[] = [];

const total = computed(() =>
  props.bars.reduce((sum, { value }) => sum + value, 0),
);
const scale = computed(() =>
  valueScale(Math.max(0, ...props.bars.map(({ value }) => value)), {
    maxSteps: MAX_GRID_STEPS,
    whole: true,
  }),
);

const shareOf = (value: number) =>
  n(total.value ? value / total.value : 0, {
    style: 'percent',
    maximumFractionDigits: 1,
  });

const describe = (index: number) => {
  const { label, value } = props.bars[index]!;
  return `${label}: ${n(value)} (${shareOf(value)})`;
};

function anchorOf(index: number) {
  const rect = barRefs[index]!.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top };
}
</script>

<template>
  <AdminChartCard
    :title="title"
    :summary="t('admin.overview.chart.total', { count: n(total) })"
  >
    <AdminChartPlot
      v-model:active="activeIndex"
      :label="title"
      :count="bars.length"
      :describe="describe"
      :anchor-of="anchorOf"
    >
      <AdminChartGrid
        aria-hidden="true"
        :ticks="scale.ticks"
        :top="scale.top"
        :format="n"
      >
        <div class="relative flex items-end gap-4 h-full">
          <div
            v-for="(bar, i) in bars"
            :key="bar.key"
            class="flex-1 h-full flex items-end justify-center"
            @pointerenter="activeIndex = i"
          >
            <!-- Like the daily bars: a flat stub for nothing, at least the radius otherwise. -->
            <div
              :ref="(el) => (barRefs[i] = el as HTMLElement | null)"
              class="w-full max-w-16 bg-accent"
              :class="bar.value ? 'rounded-t min-h-1' : 'h-px'"
              :style="
                bar.value
                  ? { height: `${(bar.value / scale.top) * 100}%` }
                  : undefined
              "
            />
          </div>
        </div>

        <template #axis>
          <div class="flex gap-4 text-xs text-on-ghost-muted">
            <span
              v-for="bar in bars"
              :key="bar.key"
              class="flex-1 min-w-0 text-center leading-tight break-words"
            >
              {{ bar.label }}
            </span>
          </div>
        </template>
      </AdminChartGrid>

      <template #tooltip="{ index }">
        <div class="text-on-ghost-muted">{{ bars[index]!.label }}</div>
        <div class="flex items-baseline gap-2">
          <span class="font-semibold text-on-ghost">{{
            n(bars[index]!.value)
          }}</span>
          <span class="text-on-ghost-muted">{{
            shareOf(bars[index]!.value)
          }}</span>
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
          <tr v-for="bar in bars" :key="bar.key">
            <th scope="row">{{ bar.label }}</th>
            <td>{{ n(bar.value) }}</td>
            <td>{{ shareOf(bar.value) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </AdminChartCard>
</template>
