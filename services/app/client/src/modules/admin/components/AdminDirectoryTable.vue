<script setup lang="ts" generic="Item extends object, Sort extends string">
import { computed, useTemplateRef, type Ref } from 'vue';
import { useRouter, type RouteLocationRaw } from 'vue-router';
import type { WindowedListState } from '@/modules/admin/composables/useServerPagedList';
import { useWindowVirtualList } from '@/modules/admin/composables/useWindowVirtualList';
import type { DirectoryColumn, SortOrder } from '@/modules/admin/types';
import { fixedTableLayout } from '@/modules/admin/utils/fixedTable';
import AdminListSummary from './AdminListSummary.vue';
import AdminSortHeader from './AdminSortHeader.vue';

/** A row's height until it is measured, in px. */
const ROW_HEIGHT = 48;

/**
 * The rows of a `useServerPagedList`, each of which opens a page of its own.
 * The `row` slot holds the cells of one.
 */
const props = defineProps<{
  list: {
    params: Readonly<Ref<{ sort: Sort; order: SortOrder }>>;
    toggleSort: (sort: Sort) => unknown;
    total: Readonly<Ref<number>>;
    state: Readonly<Ref<WindowedListState>>;
    updating: Readonly<Ref<boolean>>;
    itemAt: (index: number) => Item | undefined;
    ensureRange: (start: number, end: number) => void;
    refresh: () => void;
  };
  columns: readonly DirectoryColumn<Sort>[];
  routeOf: (item: Item) => RouteLocationRaw;
  /** Shows the row in a lighter colour, as for someone banned. */
  isMuted: (item: Item) => boolean;
  /** How many there are, once loaded. */
  count: string;
  emptyText: string;
  errorText: string;
}>();

defineSlots<{ row: (slot: { item: Item }) => unknown }>();

const router = useRouter();
const {
  params,
  toggleSort,
  total,
  state,
  updating,
  itemAt,
  ensureRange,
  refresh,
} = props.list;

const layout = fixedTableLayout(props.columns.map(({ width }) => width));
const columnCount = props.columns.length;

const bodyEl = useTemplateRef<HTMLElement>('body');
const { rows, offsetTop, offsetBottom, measureRow } = useWindowVirtualList({
  container: bodyEl,
  count: total,
  estimateSize: () => ROW_HEIGHT,
  onRangeChange: ensureRange,
});

const visibleRows = computed(() =>
  rows.value.map((row) => ({ row, item: itemAt(row.index) })),
);

/**
 * The whole row opens its page. What names it inside is a real link, so the
 * row can also be reached by keyboard and opened in a new tab; clicks on
 * links are left to them.
 */
function open(item: Item, event: MouseEvent) {
  if (event.target instanceof Element && event.target.closest('a')) return;
  // Selecting a text to copy it is no request to open the page.
  if (window.getSelection()?.toString()) return;
  void router.push(props.routeOf(item));
}
</script>

<template>
  <AdminListSummary
    :count="state === 'ready' ? count : undefined"
    @refresh="refresh"
  />

  <BaseLoading v-if="state === 'loading'" />
  <BaseLoadError v-else-if="state === 'failed'" @retry="refresh">
    {{ errorText }}
  </BaseLoadError>
  <div v-else-if="!total" class="text-center text-on-ghost-muted p-10">
    {{ emptyText }}
  </div>
  <BaseTableWrapper
    v-else
    class="transition-opacity"
    :class="{ 'opacity-60': updating }"
    :aria-busy="updating"
  >
    <table :style="layout.table" :aria-rowcount="total + 1">
      <colgroup>
        <col
          v-for="(column, index) in layout.columns"
          :key="index"
          :style="column"
        />
      </colgroup>
      <thead>
        <tr aria-rowindex="1">
          <template v-for="column in columns" :key="column.label">
            <AdminSortHeader
              v-if="column.sort"
              :label="column.label"
              :field="column.sort"
              :sort="params.sort"
              :order="params.order"
              @sort="toggleSort"
            />
            <th v-else>{{ column.label }}</th>
          </template>
        </tr>
      </thead>
      <tbody ref="body">
        <tr v-if="offsetTop" aria-hidden="true">
          <td
            :colspan="columnCount"
            class="p-0! after:hidden"
            :style="{ height: `${offsetTop}px` }"
          />
        </tr>
        <template v-for="{ row, item } in visibleRows" :key="row.index">
          <tr
            v-if="item"
            :ref="measureRow"
            :data-index="row.index"
            :aria-rowindex="row.index + 2"
            class="group cursor-pointer"
            :class="{ 'row-muted': isMuted(item) }"
            @click="open(item, $event)"
          >
            <slot name="row" :item="item" />
          </tr>
          <tr
            v-else
            :ref="measureRow"
            :data-index="row.index"
            :aria-rowindex="row.index + 2"
            aria-busy="true"
          >
            <td :colspan="columnCount">
              <BaseSkeleton height="6" radius="md" />
            </td>
          </tr>
        </template>
        <tr v-if="offsetBottom" aria-hidden="true">
          <td
            :colspan="columnCount"
            class="p-0! after:hidden"
            :style="{ height: `${offsetBottom}px` }"
          />
        </tr>
      </tbody>
    </table>
  </BaseTableWrapper>
</template>

<style scoped>
.row-muted :deep(td) {
  color: var(--color-on-ghost-muted);
}
</style>
