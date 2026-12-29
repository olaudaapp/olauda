<script setup lang="ts">
withDefaults(
  defineProps<{
    /**
     * Bends the backdrop along the rim. Off for a surface that changes size,
     * which would repaint the refraction map every frame.
     */
    clouded?: boolean;
    refraction?: boolean;
    /** Its parent's corners, unless that has none of its own. */
    corners?: 'full' | 'inherit';
  }>(),
  { clouded: false, refraction: true, corners: 'full' },
);

const CORNERS = {
  full: 'rounded-full',
  inherit: 'rounded-[inherit]',
} as const;
</script>

<template>
  <div
    class="pointer-events-none absolute inset-0"
    :class="CORNERS[corners]"
    data-glass
    aria-hidden="true"
  >
    <!-- A frosted, fully rounded glass surface filling its positioned parent,
         which places its content above it. Plain itself: opacity, a filter or
         a mask here or on any ancestor would cut the glass off from the page
         behind it. -->
    <BaseGlassRefraction v-if="refraction" />
    <div
      data-glass-surface
      class="absolute inset-0 shadow-menu inset-shadow-rim backdrop-saturate-150"
      :class="[
        CORNERS[corners],
        clouded ? 'bg-frost backdrop-blur-xs' : 'bg-glass backdrop-blur-[2px]',
      ]"
    ></div>
  </div>
</template>
