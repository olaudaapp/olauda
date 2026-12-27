<script setup lang="ts">
import { ref, inject, computed, useSlots } from 'vue';
import { Check, ChevronRight } from '@lucide/vue';
import type { Component } from 'vue';
import { useWindowSize } from '@vueuse/core';
import { MENU_SHEET_KEY } from '@/common/utils/menuSheet';
import { sfSymbolOf } from '@/common/utils/nativeMenu';

const sheetCtx = inject(MENU_SHEET_KEY, undefined);
const { width: vw } = useWindowSize();
const isMobile = computed(() => vw.value < 768 && !!sheetCtx);

const props = defineProps<{
  active?: boolean;
  isSelect?: boolean;
  isSubmenu?: boolean;
  forceHover?: boolean;
  danger?: boolean;
  icon?: Component;
  /** The system's menu goes without the icon slot's drawing, such as a picture. */
  optionalIcon?: boolean;
  disabled?: boolean;
}>();

const buttonEl = ref<HTMLButtonElement | null>(null);

// Marks for the iOS app's system menus (nativeMenu.ts). An icon slot draws the
// `icon` given beside it, or one of its own, which no system menu can show.
const slots = useSlots();
const sfSymbol = computed(() => sfSymbolOf(props.icon));
const hasCustomIcon = computed(
  () => !sfSymbol.value && !props.optionalIcon && !!(props.icon || slots.icon),
);

defineExpose({
  focus: () => buttonEl.value?.focus(),
});
</script>

<template>
  <button
    ref="buttonEl"
    type="button"
    :disabled="disabled"
    class="flex justify-between items-center w-full text-left border-0 py-2 gap-4 cursor-pointer transition-hover user-select-none disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-transparent! focus-visible:-outline-offset-2"
    :class="[
      danger
        ? 'text-danger hover:bg-danger-hover active:bg-danger-hover press:bg-danger-press!'
        : 'text-on-ghost hover:bg-ghost-hover active:bg-ghost-hover press:bg-ghost-press!',
      isMobile ? (icon ? 'pl-4' : 'pl-4.5') : icon ? 'pl-2.5' : 'pl-3',
      isMobile ? 'pr-4' : isSubmenu || isSelect ? 'pr-2.5' : 'pr-3',
      { 'font-semibold': active },
      isMobile ? 'rounded-xl min-h-12' : 'rounded-lg min-h-9',
    ]"
    :style="
      forceHover
        ? {
            backgroundColor: danger
              ? 'var(--color-danger-hover)'
              : 'var(--color-ghost-hover)',
          }
        : {}
    "
    :role="isSelect ? 'menuitemradio' : 'menuitem'"
    :aria-checked="isSelect ? active : undefined"
    data-menu-item
    :data-sf-symbol="sfSymbol"
    :data-menu-custom-icon="hasCustomIcon ? '' : undefined"
    :data-menu-danger="danger ? '' : undefined"
  >
    <span
      class="flex min-w-0 items-center"
      :class="[
        isMobile || $slots.description ? 'gap-3' : 'gap-2',
        { 'shrink-0': $slots.value },
      ]"
    >
      <slot name="icon" :size="isMobile || $slots.description ? 20 : 18">
        <component
          :is="icon"
          v-if="icon"
          :size="isMobile || $slots.description ? 20 : 18"
          class="shrink-0"
        />
      </slot>
      <span class="flex min-w-0 flex-col">
        <span
          data-menu-label
          class="truncate"
          :class="[
            active && !$slots.description ? 'font-bold' : 'font-medium',
            isMobile
              ? 'text-sm/6'
              : $slots.description
                ? 'text-sm/5'
                : 'text-sm/4',
          ]"
          ><slot></slot
        ></span>
        <span
          v-if="$slots.description"
          data-menu-description
          class="text-xs/4 text-on-ghost-muted font-normal"
          ><slot name="description"></slot
        ></span>
      </span>
    </span>

    <span
      v-if="isSubmenu || $slots.value"
      class="ml-auto flex items-center gap-1.5 min-w-0"
    >
      <span
        v-if="$slots.value"
        data-menu-value
        class="truncate text-on-ghost-muted font-normal"
        :class="isMobile ? 'text-sm/6' : 'text-sm/4'"
        ><slot name="value"></slot
      ></span>
      <ChevronRight
        v-if="isSubmenu"
        :size="18"
        class="shrink-0 transition-hover text-on-ghost-muted"
      />
      <!-- In the chevron's place, so values line up with a submenu's -->
      <span v-else-if="isSelect" aria-hidden="true" class="flex shrink-0">
        <Check v-if="active" :size="18" class="text-on-ghost" />
        <span v-else class="size-4.5"></span>
      </span>
    </span>

    <span v-if="isSelect && (isSubmenu || !$slots.value)" aria-hidden="true">
      <Check v-if="active" :size="18" class="text-on-ghost shrink-0" />
      <span v-else class="block size-4.5 shrink-0"></span>
    </span>
  </button>
</template>
