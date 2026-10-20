<script setup lang="ts">
withDefaults(
  defineProps<{
    /**
     * Bends the backdrop along the rim. Off for a surface that changes size,
     * which would repaint the refraction map every frame.
     */
    refraction?: boolean;
  }>(),
  { refraction: true },
);
</script>

<template>
  <div
    class="pointer-events-none absolute inset-0 rounded-full"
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
      class="absolute inset-0 rounded-full border border-ghost-border bg-surface/80 shadow-menu backdrop-blur-[2px] backdrop-saturate-150"
    ></div>
  </div>
</template>
