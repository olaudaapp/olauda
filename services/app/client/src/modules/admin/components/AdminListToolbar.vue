<script setup lang="ts">
import { computed, ref } from 'vue';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import type { ListFilter } from '@/modules/admin/types';
import AdminFilterButton from './AdminFilterButton.vue';
import AdminFilterSheet from './AdminFilterSheet.vue';

const props = defineProps<{
  id: string;
  placeholder: string;
  /** How many there are, once loaded. */
  count?: string;
  filters: readonly ListFilter[];
  /** The order, which a table's headings choose where there is one. */
  sorting: string;
  sortingOptions: ListFilter['options'];
}>();

const search = defineModel<string>('search', { required: true });

const emit = defineEmits<{
  change: [key: string, value: string];
  sort: [sorting: string];
}>();

const SORTING = 'sorting';

const isMobile = useIsMobileViewport();
const sheetOpen = ref(false);
const isFiltered = computed(() =>
  props.filters.some(({ value, options }) => value !== options[0]?.value),
);

const choices = computed<ListFilter[]>(() => [
  ...props.filters,
  {
    key: SORTING,
    label: 'Sort By',
    value: props.sorting,
    options: props.sortingOptions,
  },
]);

function choose(key: string, value: string) {
  if (key === SORTING) emit('sort', value);
  else emit('change', key, value);
}
</script>

<!-- Above a list: what to search it by, its filters, and how much it holds. -->
<template>
  <div class="mb-2 flex flex-wrap items-center gap-2">
    <div class="min-w-0 flex-1 md:w-80 md:flex-none">
      <BaseSearchInput :id="id" v-model="search" :placeholder="placeholder" />
    </div>
    <AdminFilterButton
      v-if="isMobile"
      :active="isFiltered"
      @click="sheetOpen = true"
    />
    <template v-else>
      <BaseSelect
        v-for="filter in filters"
        :key="filter.key"
        class="w-42"
        :model-value="filter.value"
        :options="filter.options"
        :title="filter.label"
        @update:model-value="(value) => emit('change', filter.key, value)"
      />
    </template>
    <span
      class="type-secondary tabular-nums max-md:w-full md:ml-auto"
      aria-live="polite"
      >{{ count }}</span
    >
  </div>

  <AdminFilterSheet
    :open="isMobile && sheetOpen"
    :filters="choices"
    @change="choose"
    @close="sheetOpen = false"
  />
</template>
