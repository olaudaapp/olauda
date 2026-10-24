<script setup lang="ts">
withDefaults(
  defineProps<{
    /**
     * Bends the backdrop along the rim. Off for a surface that changes size,
     * which would repaint the refraction map every frame.
     */
    clouded?: boolean;
    refraction?: boolean;
    rounded?: string;
  }>(),
  { clouded: false, refraction: true, rounded: 'full' },
);
</script>

<template>
  <div
    class="pointer-events-none absolute inset-0"
    :class="'rounded-' + rounded"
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
        'rounded-' + rounded,
        clouded
          ? 'bg-frost backdrop-blur-[4px]'
          : 'bg-glass backdrop-blur-[2px]',
      ]"
    ></div>
  </div>
</template>
