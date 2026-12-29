<script lang="ts">
import { ref } from 'vue';

const activeTrigger = ref<HTMLElement | null>(null);
</script>

<script setup lang="ts">
import type { MenuRef } from '@/common/types';
import { computed, onBeforeUnmount, inject, useId } from 'vue';
import { useEventListener } from '@vueuse/core';
import type { Component } from 'vue';
import { useMenuPosition } from '@/common/composables/useMenuPosition';
import { useIsInMenuSheet } from '@/common/composables/useMenuSheetViews';
import { MENU_SHEET_KEY } from '@/common/utils/menuSheet';
import { NATIVE_MENU_KEY } from '@/common/utils/nativeMenu';

const props = defineProps<{
  label?: string;
  icon?: Component;
  disabled?: boolean;
}>();

const triggerRef = ref<HTMLElement | null>(null);
const menuComponentRef = ref<MenuRef | null>(null);
const menuRef = computed(() => menuComponentRef.value?.menuEl || null);

const sheetCtx = inject(MENU_SHEET_KEY, undefined);
const isInNativeMenu = inject(NATIVE_MENU_KEY, undefined);
const isMobile = useIsInMenuSheet();

const submenuId = `sub-${useId()}`;
const isMobileActive = computed(
  () => sheetCtx?.activeViewId.value === submenuId,
);

function drillDown() {
  if (!props.disabled) {
    sheetCtx?.pushView(submenuId, props.label ?? '');
  }
}

const isOpen = computed(
  () =>
    activeTrigger.value !== null && activeTrigger.value === triggerRef.value,
);

function onMouseEnter() {
  if (!props.disabled) {
    activeTrigger.value = triggerRef.value;
  }
}

// Only an open submenu listens on the whole document.
const documentWhileOpen = () => (isOpen.value ? document : null);

useEventListener(documentWhileOpen, ['mouseover', 'focusin'], (e: Event) => {
  const target = e.target as HTMLElement;
  const isInside =
    triggerRef.value?.contains(target) || menuRef.value?.contains(target);
  const isOnItem = target.closest('[role="menuitem"], [role="menuitemradio"]');
  if (!isInside && isOnItem) closeSubmenu();
});

function closeSubmenu() {
  if (isOpen.value) activeTrigger.value = null;
}

// Escape or a press outside it. A press on its own item, which the pointer
// rests on, keeps it open like the hover that opened it.
function dismissSubmenu() {
  if (!triggerRef.value?.matches(':hover')) closeSubmenu();
}

onBeforeUnmount(closeSubmenu);

const submenuStyles = useMenuPosition(triggerRef, menuRef, {
  placement: 'right-start',
  offset: 0,
});
</script>

<template>
  <!-- Read out of sight for the iOS app's system menu: its items right below
       the button that opens them, which nativeMenu.ts reads as a submenu. -->
  <div v-if="isInNativeMenu" data-menu-submenu>
    <BaseMenuButton :icon="icon" is-submenu :disabled="disabled" type="button">
      <template v-if="$slots.icon" #icon="{ size }">
        <slot name="icon" :size="size"></slot>
      </template>
      <slot name="label">{{ label }}</slot>
      <template v-if="$slots.value" #value><slot name="value"></slot></template>
    </BaseMenuButton>
    <div data-menu-children>
      <slot></slot>
    </div>
  </div>
  <div
    v-else
    class="relative"
    @mouseenter="!isMobile && onMouseEnter()"
    @focusin="!isMobile && onMouseEnter()"
  >
    <div ref="triggerRef">
      <BaseMenuButton
        :icon="icon"
        is-submenu
        :disabled="disabled"
        :force-hover="isOpen && !isMobile"
        type="button"
        aria-haspopup="true"
        :aria-expanded="isMobile ? isMobileActive : isOpen"
        @click="isMobile ? drillDown() : undefined"
      >
        <template v-if="$slots.icon" #icon="{ size }">
          <slot name="icon" :size="size"></slot>
        </template>
        <slot name="label">{{ label }}</slot>
        <template v-if="$slots.value" #value
          ><slot name="value"></slot
        ></template>
      </BaseMenuButton>
    </div>

    <template v-if="!isMobile">
      <BaseMenu
        ref="menuComponentRef"
        :open="isOpen"
        :takes-focus="false"
        :style="submenuStyles"
        @close="dismissSubmenu"
      >
        <slot></slot>
      </BaseMenu>
    </template>

    <Teleport
      v-if="sheetCtx?.submenuTarget.value"
      :to="sheetCtx.submenuTarget.value"
    >
      <div v-show="isMobileActive">
        <slot></slot>
      </div>
    </Teleport>
  </div>
</template>
