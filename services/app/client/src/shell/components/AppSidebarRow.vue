<script setup lang="ts">
import type { Component } from 'vue';
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import { BESIDE_SIDEBAR_OFFSET } from '@/shell/utils/sidebarOffset';

defineOptions({ inheritAttrs: false });

defineProps<{
  label: string;
  icon: Component;
  /** Makes it a link to that page, which can open in a new tab. */
  to?: RouteLocationRaw;
  /**
   * One of the tabs of an AppSidebarList. Like the tab bar's, it does not
   * answer the pointer, whose fill would read as a second selection.
   */
  tab?: boolean;
  /** It is the page on screen; AppSidebarList draws the fill behind it. */
  active?: boolean;
  /** Steps back behind the app's own pages. */
  muted?: boolean;
  /** It fades as one with the rows around it, so its label does not on its own. */
  grouped?: boolean;
  /** Names it beside the row, for the icon rail, which shows no labels. */
  tooltip?: boolean;
  shortcut?: string[];
}>();
</script>

<!-- Its contents keep the open sidebar's width and are cut off by the row, so
     closing the sidebar neither moves an icon nor wraps or shortens a label. -->
<template>
  <BaseTooltip
    :content="label"
    placement="right"
    :offset="BESIDE_SIDEBAR_OFFSET"
    :shortcut="shortcut"
    :disabled="!tooltip"
    class="flex w-fit"
  >
    <component
      :is="to ? RouterLink : 'button'"
      v-bind="$attrs"
      :type="to ? undefined : 'button'"
      :to="to"
      :aria-current="active ? 'page' : undefined"
      class="sidebar-row relative flex h-10 shrink-0 cursor-pointer items-center overflow-hidden rounded-full text-left text-on-ghost"
      :class="{
        'transition-hover hover:bg-ghost-hover press:bg-ghost-press': !tab,
      }"
    >
      <span class="flex w-60 shrink-0 items-center gap-3 pr-3 pl-2.5">
        <span
          class="flex w-5 shrink-0 justify-center"
          :class="{ 'text-on-ghost-muted': muted }"
        >
          <slot name="icon">
            <component :is="icon" :size="muted ? 18 : 20" aria-hidden="true" />
          </slot>
        </span>
        <span
          class="min-w-0 flex-1 truncate text-sm/5 font-medium"
          :class="{ 'sidebar-label': !grouped }"
          >{{ label }}</span
        >
        <span
          v-if="$slots.trailing"
          class="sidebar-label shrink-0 text-[0.8125rem]/5 text-on-ghost-muted tabular-nums"
        >
          <slot name="trailing"></slot>
        </span>
      </span>
    </component>
  </BaseTooltip>
</template>
