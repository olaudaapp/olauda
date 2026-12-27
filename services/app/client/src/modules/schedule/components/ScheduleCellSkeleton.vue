<script setup lang="ts">
defineProps<{
  gridColumn: number;
  gridRow: number;
  /** Placed in the row the grid names for this slot, see --slot-N-row. */
  slotNumber: number;
}>();
</script>

<template>
  <div
    :style="{
      gridColumn: `${gridColumn} / span 1`,
      gridRow: `var(--slot-${slotNumber}-row, ${gridRow}) / span 1`,
    }"
  >
    <BaseSkeleton
      width="full"
      height="full"
      radius="xl"
      class="h-full min-h-15.5"
    />
  </div>
</template>
