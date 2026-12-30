<script setup lang="ts">
import { computed } from 'vue';
import { formatNumber, formatShare } from '@/modules/admin/utils/format';
import AdminChartCard from './AdminChartCard.vue';

export interface SharePart {
  label: string;
  value: number;
}

const props = defineProps<{
  title: string;
  /** Counts that add up to the whole, in the order they are drawn. */
  parts: readonly SharePart[];
}>();

const total = computed(() =>
  props.parts.reduce((sum, { value }) => sum + value, 0),
);

const bars = computed(() =>
  props.parts.map(({ label, value }) => ({
    label,
    count: formatNumber(value),
    share: total.value ? value / total.value : 0,
  })),
);
</script>

<!-- The parts of a whole: what each is, how much of it and how many. -->
<template>
  <AdminChartCard :title="title" :summary="formatNumber(total)">
    <ul class="flex flex-col gap-3 pb-1.5">
      <li v-for="bar in bars" :key="bar.label" class="flex flex-col gap-1.5">
        <span class="flex items-baseline justify-between gap-3 text-sm">
          <span class="min-w-0 truncate text-on-ghost-muted">{{
            bar.label
          }}</span>
          <span class="flex shrink-0 gap-2 tabular-nums">
            <span class="text-on-ghost-muted">{{ bar.count }}</span>
            <span class="w-12 text-right font-medium">{{
              formatShare(bar.share)
            }}</span>
          </span>
        </span>
        <span class="h-1.5 overflow-hidden rounded-full bg-chart-empty">
          <span
            class="block h-full rounded-full bg-chart"
            :style="{ width: `${bar.share * 100}%` }"
          ></span>
        </span>
      </li>
    </ul>
  </AdminChartCard>
</template>
