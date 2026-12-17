<script setup lang="ts">
import { usesSystemContextMenus } from '@/common/utils/nativeMenu';

/*
 * In the iOS app, what an item with a menu (useLongPress) holds so the system
 * tracks the hold: the item lifts, the system's haptic plays, and its menu
 * shows beneath it (nativeMenu.ts). Elsewhere it renders nothing.
 *
 * WebKit gives that hold to links only, and lifts a link without text as its
 * whole box with everything drawn in it, so this is an empty link spread over
 * the item: it goes inside the item's own control, in a positioned element
 * the size of the item. Being inside the control, a tap still presses it and
 * reaches its handlers; hidden from assistive technology, it adds nothing the
 * control does not already say.
 */

function passTapToItem(event: MouseEvent) {
  // Its own address leads nowhere.
  event.preventDefault();
  const link = (
    event.currentTarget as HTMLElement
  ).parentElement?.closest<HTMLElement>('a[href]');
  if (!link) return;
  // A link around it would see the click as cancelled and ignore it.
  event.stopPropagation();
  link.click();
}
</script>

<template>
  <a
    v-if="usesSystemContextMenus()"
    href="#"
    aria-hidden="true"
    tabindex="-1"
    data-context-menu-area
    class="absolute inset-0 z-1 [-webkit-touch-callout:default]"
    @click="passTapToItem"
  ></a>
</template>
