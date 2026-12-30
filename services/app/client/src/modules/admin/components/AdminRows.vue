<script setup lang="ts" generic="Item extends object">
import { computed } from 'vue';
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import {
  useIsMobileViewport,
  useIsWideViewport,
} from '@/common/composables/useViewport';
import AdminRow from './AdminRow.vue';
import AdminTable from './AdminTable.vue';

const props = defineProps<{
  items: readonly Item[];
  itemKey: (item: Item) => string;
  /** The table's headings, that of what names an item first. */
  columns: readonly { label: string; numeric?: boolean }[];
  /** The page about an item. */
  to?: (item: Item) => RouteLocationRaw;
  /** The table is too wide for a tablet, which gets the rows as well. */
  wide?: boolean;
}>();

defineSlots<{
  /** What names an item: its first cell, or its first line on a phone. */
  name(props: { item: Item }): unknown;
  /** What sets it apart, beside its name. */
  mark?(props: { item: Item }): unknown;
  /** The table's other cells. */
  cells(props: { item: Item }): unknown;
  /** What the cells say, in words, on a phone. */
  summary(props: { item: Item }): unknown;
  /** What can be done about it. */
  action?(props: { item: Item }): unknown;
  /** What a phone shows at the end of a row; the action unless given. */
  end?(props: { item: Item }): unknown;
}>();

const isMobile = useIsMobileViewport();
const isWide = useIsWideViewport();
const showsRows = computed(() => (props.wide ? !isWide.value : isMobile.value));
/** Figures stay together at the end instead of spreading over the page. */
const hasFigures = computed(() => props.columns.some(({ numeric }) => numeric));
</script>

<!-- A short list, whole on the page: a table, or rows on a phone, where a
     table would hide its last columns and the actions with them. -->
<template>
  <ul v-if="showsRows" class="row-bleed">
    <li v-for="(item, index) in items" :key="itemKey(item)">
      <div v-if="index" class="separator-row"></div>
      <AdminRow :to="to?.(item)">
        <slot name="name" :item="item"></slot>
        <slot name="mark" :item="item"></slot>
        <template #summary><slot name="summary" :item="item"></slot></template>
        <template v-if="$slots.end || $slots.action" #end>
          <slot name="end" :item="item">
            <slot name="action" :item="item"></slot>
          </slot>
        </template>
      </AdminRow>
    </li>
  </ul>
  <AdminTable v-else>
    <table>
      <thead>
        <tr>
          <th
            v-for="column in columns"
            :key="column.label"
            :data-numeric="column.numeric || undefined"
          >
            {{ column.label }}
          </th>
          <th v-if="$slots.action"><span class="sr-only">Actions</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="item in items" :key="itemKey(item)">
          <td :class="{ 'w-full': hasFigures }">
            <component
              :is="to ? RouterLink : 'span'"
              :to="to?.(item)"
              :class="{ 'font-medium hover:underline': to }"
              ><slot name="name" :item="item"></slot
            ></component>
            <slot name="mark" :item="item"></slot>
          </td>
          <slot name="cells" :item="item"></slot>
          <td v-if="$slots.action" class="w-px py-0! text-right">
            <slot name="action" :item="item"></slot>
          </td>
        </tr>
      </tbody>
    </table>
  </AdminTable>
</template>
