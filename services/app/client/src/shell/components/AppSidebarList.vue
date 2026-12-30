<script lang="ts">
import type { Component } from 'vue';
import type { RouteLocationRaw } from 'vue-router';

/** A page the sidebar leads to. */
export interface SidebarEntry {
  id: string;
  label: string;
  icon: Component;
  to: RouteLocationRaw;
}
</script>

<script setup lang="ts" generic="Entry extends SidebarEntry">
import { computed, reactive, ref, watch } from 'vue';
import { useEventListener } from '@vueuse/core';
import AppSidebarRow from './AppSidebarRow.vue';

const props = defineProps<{
  entries: Entry[];
  activeId: string | null;
  /** Another list holds the selection, so this one gives it up at once. */
  selectionElsewhere: boolean;
  /** Names the rows beside them, for the icon rail. */
  tooltips: boolean;
}>();

defineSlots<{
  /** At the end of a row. */
  trailing?(props: { entry: Entry }): unknown;
}>();

const activeIndex = computed(() =>
  props.entries.findIndex(({ id }) => id === props.activeId),
);

/** The row held down with the mouse, which the selection goes to ahead of the click. */
const pressedIndex = ref(-1);

function onPointerDown(event: PointerEvent, index: number) {
  const opensHere =
    event.pointerType === 'mouse' &&
    event.button === 0 &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey;
  // Without a selection to move, the other list still shows its own.
  if (opensHere && activeIndex.value >= 0) pressedIndex.value = index;
}

function release() {
  pressedIndex.value = -1;
}
// The click follows the release before anything is painted.
useEventListener(window, ['pointerup', 'pointercancel', 'blur'], release);

/**
 * The fill behind the selected row, the only one in the sidebar. It slides from
 * row to row; coming back to a list without one, it shows up in place.
 */
const selection = reactive({ index: 0, visible: false, slides: false });
watch(
  () => (pressedIndex.value >= 0 ? pressedIndex.value : activeIndex.value),
  (index, before) => {
    selection.visible = index >= 0;
    selection.slides = before !== undefined && before >= 0;
    if (index >= 0) selection.index = index;
  },
  { immediate: true },
);
</script>

<template>
  <div class="relative">
    <span
      aria-hidden="true"
      class="sidebar-row pointer-events-none absolute top-0 left-0 h-10 rounded-full bg-ghost-hover"
      :class="[
        { 'dissolve-leave-to': !selection.visible },
        selection.visible
          ? selection.slides
            ? 'transition-[translate] duration-400 ease-spring'
            : 'dissolve-enter-active'
          : { 'dissolve-leave-active': !selectionElsewhere },
      ]"
      :style="{ translate: `0 ${selection.index * 100}%` }"
    ></span>
    <ul>
      <li v-for="(entry, index) in entries" :key="entry.id">
        <AppSidebarRow
          :label="entry.label"
          :icon="entry.icon"
          :to="entry.to"
          tab
          :active="index === activeIndex"
          :tooltip="tooltips"
          @pointerdown="onPointerDown($event, index)"
        >
          <template v-if="$slots.trailing" #trailing>
            <slot name="trailing" :entry="entry"></slot>
          </template>
        </AppSidebarRow>
      </li>
    </ul>
  </div>
</template>
