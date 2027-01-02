<script setup lang="ts" generic="TSort extends string">
import { computed } from 'vue';
import { ArrowDownIcon, ArrowUpIcon } from '@/common/icons';
import type { SortOrder } from '@/modules/admin/types';

const props = defineProps<{
  label: string;
  field: TSort;
  sort: TSort;
  order: SortOrder;
}>();

const emit = defineEmits<{
  (e: 'sort', field: TSort): void;
}>();

const active = computed(() => props.sort === props.field);
const icon = computed(() =>
  props.order === 'asc' ? ArrowUpIcon : ArrowDownIcon,
);
const ariaSort = computed(() => {
  if (!active.value) return 'none';
  return props.order === 'asc' ? 'ascending' : 'descending';
});
</script>

<template>
  <th :aria-sort="ariaSort">
    <button
      type="button"
      class="inline-flex items-center gap-1 whitespace-nowrap hover:text-on-ghost hover:underline"
      :class="{ 'text-on-ghost': active }"
      @click="emit('sort', props.field)"
    >
      {{ props.label }}
      <component :is="icon" v-if="active" :size="16" aria-hidden="true" />
    </button>
  </th>
</template>
