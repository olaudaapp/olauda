<!--
  The actions that finish a page, in reach at the bottom of the screen however
  long the page is. It reaches through the page's 24px gutters.
-->
<template>
  <div
    class="solid-buttons-on-canvas sticky bottom-(--tab-bar-height) z-(--z-docked) mt-auto flex gap-2 pt-6 pb-4 *:max-md:shrink! md:justify-end md:pb-6"
  >
    <!-- Reaches behind the tab bar, so nothing shows again below it. -->
    <BaseScrollFade
      class="-inset-x-6 -top-2 bottom-[calc(-1*var(--tab-bar-height))] -scale-y-100"
    />
    <slot />
  </div>
</template>
