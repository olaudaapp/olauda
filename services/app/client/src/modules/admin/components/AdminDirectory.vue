<script setup lang="ts" generic="Item extends object, Sort extends string">
import { computed, useTemplateRef, type Ref } from 'vue';
import { useRoute, useRouter, type RouteLocationRaw } from 'vue-router';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import type { WindowedListState } from '@/modules/admin/composables/useServerPagedList';
import { useWindowVirtualList } from '@/modules/admin/composables/useWindowVirtualList';
import type { DirectoryColumn, SortOrder } from '@/modules/admin/types';
import { fixedTableLayout } from '@/modules/admin/utils/fixedTable';
import { useTabReselect } from '@/shell/composables/useTabReselect';
import AdminRow from './AdminRow.vue';
import AdminSortHeader from './AdminSortHeader.vue';
import AdminTable from './AdminTable.vue';

/** Heights until a row is measured, in px. */
const TABLE_ROW_HEIGHT = 40;
const PHONE_ROW_HEIGHT = 61;

/**
 * The items of a `useServerPagedList`, each of which opens a page of its own:
 * a table, or rows of two lines on a phone.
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
  emptyText: string;
  errorText: string;
}>();

defineSlots<{
  icon?(props: { item: Item }): unknown;
  /** What names an item: its first cell, or its first line on a phone. */
  name(props: { item: Item }): unknown;
  /** What sets it apart, beside its name. */
  mark?(props: { item: Item }): unknown;
  /** The table's other cells. */
  cells(props: { item: Item }): unknown;
  /** What matters of the cells, in words, on a phone. */
  summary(props: { item: Item }): unknown;
}>();

const router = useRouter();
const isMobile = useIsMobileViewport();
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

const layout = computed(() =>
  fixedTableLayout(props.columns.map(({ width }) => width)),
);
const columnCount = computed(() => props.columns.length);

const bodyEl = useTemplateRef<HTMLElement>('body');
const { rows, offsetTop, offsetBottom, measureRow } = useWindowVirtualList({
  container: bodyEl,
  count: total,
  estimateSize: () => (isMobile.value ? PHONE_ROW_HEIGHT : TABLE_ROW_HEIGHT),
  // A phone turned on its side can get the table, whose rows are lower.
  layout: () => (isMobile.value ? 'rows' : 'table'),
  onRangeChange: ensureRange,
});

const visibleRows = computed(() =>
  rows.value.map((row) => ({ row, item: itemAt(row.index) })),
);

// At once, as rows measured on the way would stop a smooth scroll.
useTabReselect(String(useRoute().name), () =>
  window.scrollTo({ top: 0, behavior: 'instant' }),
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
  <BaseLoading v-if="state === 'loading'" />
  <BaseLoadError v-else-if="state === 'failed'" @retry="refresh">
    {{ errorText }}
  </BaseLoadError>
  <BaseEmptyState v-else-if="!total">{{ emptyText }}</BaseEmptyState>
  <ul
    v-else-if="isMobile"
    ref="body"
    class="row-bleed transition-opacity"
    :class="{ 'opacity-60': updating }"
    :aria-busy="updating"
  >
    <li
      v-if="offsetTop"
      aria-hidden="true"
      :style="{ height: `${offsetTop}px` }"
    ></li>
    <li
      v-for="{ row, item } in visibleRows"
      :key="row.index"
      :ref="measureRow"
      :data-index="row.index"
      :aria-setsize="total"
      :aria-posinset="row.index + 1"
      :aria-busy="!item"
    >
      <div v-if="row.index" class="separator-row"></div>
      <AdminRow v-if="item" :to="routeOf(item)">
        <template v-if="$slots.icon" #icon>
          <slot name="icon" :item="item"></slot>
        </template>
        <slot name="name" :item="item"></slot>
        <slot name="mark" :item="item"></slot>
        <template #summary><slot name="summary" :item="item"></slot></template>
      </AdminRow>
      <div v-else class="flex h-15 items-center px-4">
        <BaseSkeleton height="8" radius="md" />
      </div>
    </li>
    <li
      v-if="offsetBottom"
      aria-hidden="true"
      :style="{ height: `${offsetBottom}px` }"
    ></li>
  </ul>
  <AdminTable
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
              :data-numeric="column.numeric || undefined"
              @sort="toggleSort"
            />
            <th v-else :data-numeric="column.numeric || undefined">
              {{ column.label }}
            </th>
          </template>
        </tr>
      </thead>
      <tbody ref="body">
        <tr v-if="offsetTop" aria-hidden="true">
          <td
            :colspan="columnCount"
            class="p-0!"
            :style="{ height: `${offsetTop}px` }"
          />
        </tr>
        <template v-for="{ row, item } in visibleRows" :key="row.index">
          <tr
            v-if="item"
            :ref="measureRow"
            :data-index="row.index"
            :aria-rowindex="row.index + 2"
            class="group"
            data-opens
            @click="open(item, $event)"
          >
            <td>
              <div class="flex min-w-0 items-center gap-2">
                <slot name="icon" :item="item"></slot>
                <RouterLink
                  :to="routeOf(item)"
                  class="truncate font-medium group-hover:underline"
                  ><slot name="name" :item="item"></slot
                ></RouterLink>
                <slot name="mark" :item="item"></slot>
              </div>
            </td>
            <slot name="cells" :item="item"></slot>
          </tr>
          <tr
            v-else
            :ref="measureRow"
            :data-index="row.index"
            :aria-rowindex="row.index + 2"
            aria-busy="true"
          >
            <td :colspan="columnCount">
              <BaseSkeleton height="5" radius="md" />
            </td>
          </tr>
        </template>
        <tr v-if="offsetBottom" aria-hidden="true">
          <td
            :colspan="columnCount"
            class="p-0!"
            :style="{ height: `${offsetBottom}px` }"
          />
        </tr>
      </tbody>
    </table>
  </AdminTable>
</template>
